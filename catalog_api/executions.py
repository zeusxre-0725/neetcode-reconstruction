"""Owner-facing execution API. Only the isolated controller can grade submissions."""
import hashlib
import json
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, JsonValue, model_validator

from . import cursors
from .auth import current_owner, learner_db, write_owner
from .models import Page, PublicModel

router = APIRouter()
Owner = Annotated[UUID, Depends(current_owner)]
Writer = Annotated[UUID, Depends(write_owner)]
Database = Annotated[psycopg.Connection, Depends(learner_db, scope="function")]
Mode = Literal["sample", "submit"]


class ExecutionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revision_id: UUID = Field(alias="revisionId")
    language: Literal["python"]
    source: str
    mode: Mode
    sample_case_ids: list[UUID] | None = Field(None, alias="sampleCaseIds", max_length=10)

    @model_validator(mode="after")
    def validate_payload(self):
        if "\0" in self.source:
            raise ValueError("invalid source")
        if len(self.source.encode("utf-8")) > 32768:
            raise HTTPException(413, "source_too_large")
        selection = self.sample_case_ids or []
        if self.mode == "sample" and (not selection or len(set(selection)) != len(selection)):
            raise ValueError("select distinct examples")
        if self.mode == "submit" and "sample_case_ids" in self.model_fields_set:
            raise ValueError("submit uses the published grading suite")
        return self


class ExecutionSummary(PublicModel):
    id: UUID
    mode: Mode
    state: Literal["queued", "running", "finished"]
    verdict: str | None
    finished_at: datetime | None


class SampleCase(PublicModel):
    case_id: UUID
    outcome: str
    actual: JsonValue = None


class ExecutionDetail(ExecutionSummary):
    details_available: bool | None = None
    cases: list[SampleCase] | None = None


class HistoryItem(ExecutionSummary):
    problem_id: UUID
    problem_slug: str
    revision_id: UUID
    language: str
    created_at: datetime


class AttemptSource(PublicModel):
    revision_id: UUID
    language: str
    source: str


def detail(db, owner, execution_id, response):
    db.execute("SELECT learner.expire_pending()")
    row = db.execute("""SELECT id,mode,state,verdict,finished_at,cases FROM learner.execution
        WHERE account_id=%s AND id=%s""", (owner, execution_id)).fetchone()
    if row is None:
        raise HTTPException(404)
    cases = row.pop("cases")
    if row["state"] != "finished":
        response.headers["Retry-After"] = "1"
    elif row["mode"] == "sample":
        row["details_available"] = cases is not None
        if cases is not None:
            row["cases"] = cases
    return row


@router.post("/executions", response_model=ExecutionDetail, response_model_exclude_unset=True, status_code=202)
def create(data: ExecutionInput, owner: Writer, db: Database, response: Response,
           key: Annotated[UUID, Header(alias="Idempotency-Key")]):
    selection = data.sample_case_ids or []
    normalized = [str(data.revision_id), data.language, data.mode, data.source, list(map(str, selection))]
    digest = hashlib.sha256(json.dumps(normalized, separators=(",", ":")).encode()).hexdigest()
    row = db.execute("""SELECT job,failure FROM learner.enqueue(%s,%s,%s,%s,%s::uuid[],%s,%s)""",
                     (data.revision_id, data.language, data.mode, data.source, selection, key, digest)).fetchone()
    if row["failure"]:
        code = row["failure"]
        status = {"idempotency_conflict": 409, "revision_changed": 409, "invalid_input": 422,
                  "judge_unavailable": 503, "quota_exceeded": 429, "sign_in_required": 401}[code]
        retry = {"Retry-After": "5" if status == 503 else "60"} if status in (429, 503) else None
        raise HTTPException(status, code, headers=retry)
    result = detail(db, owner, row["job"], response)
    response.headers["Location"] = f'/api/v1/executions/{row["job"]}'
    if result["state"] == "finished":
        response.status_code = 200
    return result


@router.get("/executions/{execution_id}", response_model=ExecutionDetail, response_model_exclude_unset=True)
def read(execution_id: UUID, owner: Owner, db: Database, response: Response):
    return detail(db, owner, execution_id, response)


@router.get("/executions/{execution_id}/source", response_model=AttemptSource)
def source(execution_id: UUID, owner: Owner, db: Database):
    row = db.execute("""SELECT e.revision_id,e.language,p.source FROM learner.execution e
        LEFT JOIN learner.execution_payload p ON p.execution_id=e.id WHERE e.account_id=%s AND e.id=%s""",
                     (owner, execution_id)).fetchone()
    if row is None:
        raise HTTPException(404)
    if row["source"] is None:
        raise HTTPException(410, "source_expired")
    return row


@router.get("/me/executions", response_model=Page[HistoryItem])
def history(request: Request, owner: Owner, db: Database, mode: Mode | None = None,
            problem_id: Annotated[UUID | None, Query(alias="problemId")] = None,
            limit: Annotated[int, Query(ge=1, le=100)] = 25, cursor: str | None = None):
    db.execute("SELECT learner.expire_pending()")
    secret = request.app.state.cursor_secret
    binding = cursors.query_binding("executions", str(owner), str(problem_id), mode)
    timestamp, last_id = cursors.decode(secret, cursor, binding, 1) if cursor else (None, None)
    rows = db.execute("""SELECT id,problem_id,problem_slug,revision_id,language,mode,state,verdict,created_at,
        finished_at FROM learner.execution WHERE account_id=%s AND (%s::uuid IS NULL OR problem_id=%s)
        AND (%s::text IS NULL OR mode=%s) AND (%s::timestamptz IS NULL OR (created_at,id)<(%s,%s::uuid))
        ORDER BY created_at DESC,id DESC LIMIT %s""",
        (owner, problem_id, problem_id, mode, mode, timestamp, timestamp, last_id, limit+1)).fetchall()
    token = None
    if len(rows) > limit:
        last = rows[limit-1]
        token = cursors.encode(secret, binding, 1, [str(last["created_at"]), str(last["id"])])
    return {"items": rows[:limit], "nextCursor": token}
