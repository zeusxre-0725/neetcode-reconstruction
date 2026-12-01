"""Authenticated drafts and per-track projections of exercise completion."""
import re
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, field_validator

from . import cursors
from .auth import current_owner, learner_db, write_owner
from .models import Page, PublicModel

router = APIRouter(prefix="/api/v1/me")
Owner = Annotated[UUID, Depends(current_owner)]
Writer = Annotated[UUID, Depends(write_owner)]
Database = Annotated[psycopg.Connection, Depends(learner_db, scope="function")]
Language = Literal["python"]


class DraftInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str

    @field_validator("source")
    @classmethod
    def valid_source(cls, value: str) -> str:
        if "\x00" in value:
            raise ValueError("source contains a null byte")
        if len(value.encode("utf-8")) > 32768:
            raise HTTPException(413, "source_too_large")
        return value


class Draft(PublicModel):
    source: str
    updated_at: datetime


class DraftSummary(PublicModel):
    revision_id: UUID
    version_number: int
    language: str
    updated_at: datetime


@router.get("/drafts/{revision_id}/{language}", response_model=Draft)
def get_draft(revision_id: UUID, language: Language, owner: Owner, db: Database, response: Response):
    row = db.execute("""SELECT source, updated_at, version FROM learner.draft
        WHERE account_id=%s AND revision_id=%s AND language=%s""", (owner, revision_id, language)).fetchone()
    if row is None:
        raise HTTPException(404)
    response.headers["ETag"] = f'"{row["version"]}"'
    return row


@router.put("/drafts/{revision_id}/{language}", response_model=Draft)
def save_draft(revision_id: UUID, language: Language, data: DraftInput, owner: Writer, db: Database,
               response: Response, if_match: Annotated[str | None, Header()] = None,
               if_none_match: Annotated[str | None, Header()] = None):
    key = (owner, revision_id, language)
    if not db.execute("SELECT 1 FROM learner.published_language WHERE revision_id=%s AND language=%s",
                      key[1:]).fetchone():
        raise HTTPException(404)
    if if_none_match == "*" and if_match is None:
        row = db.execute("""INSERT INTO learner.draft(account_id,revision_id,language,source)
            VALUES (%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING source,version,updated_at""",
                         (*key, data.source)).fetchone()
        response.status_code = 201
    elif if_none_match is None and if_match and re.fullmatch(r'"[1-9][0-9]{0,17}"', if_match):
        row = db.execute("""UPDATE learner.draft SET source=%s, version=version+1, updated_at=clock_timestamp()
            WHERE account_id=%s AND revision_id=%s AND language=%s AND version=%s
            RETURNING source,version,updated_at""", (data.source, *key, int(if_match[1:-1]))).fetchone()
    elif if_none_match is None and if_match is None:
        raise HTTPException(428, "precondition_required")
    else:
        raise HTTPException(412, "draft_conflict")
    if row is None:
        raise HTTPException(412, "draft_conflict")
    response.headers["ETag"] = f'"{row["version"]}"'
    return row


@router.get("/problems/{problem_id}/drafts", response_model=Page[DraftSummary])
def draft_history(problem_id: UUID, owner: Owner, db: Database, request: Request,
                  limit: Annotated[int, Query(ge=1, le=100)] = 25, cursor: str | None = None):
    binding = cursors.query_binding("python-drafts", str(owner), str(problem_id))
    secret = request.app.state.cursor_secret
    after = cursors.decode(secret, cursor, binding, "v1")[0] if cursor else None
    rows = db.execute("""SELECT d.revision_id,r.version AS version_number,d.language,d.updated_at
        FROM learner.draft d JOIN learner.published_language r USING (revision_id,language)
        WHERE d.account_id=%s AND r.problem_id=%s AND d.language='python'
        AND (%s::integer IS NULL OR r.version < %s) ORDER BY r.version DESC LIMIT %s""",
                      (owner, problem_id, after, after, limit + 1)).fetchall()
    token = cursors.encode(secret, binding, "v1", [rows[limit-1]["version_number"]]) if len(rows)>limit else None
    return Page[DraftSummary](items=rows[:limit], next_cursor=token)


@router.get("/tracks/{slug}/progress")
def track_progress(slug: str, owner: Owner, db: Database):
    # A single snapshot joins currently visible memberships to distinct exercise outcomes.
    # Sample successes and superseded draft revisions cannot create solved credit.
    rows = db.execute("""
        WITH attempts AS (
            SELECT problem_id, bool_or(state='finished' AND verdict='accepted') AS solved
            FROM learner.execution WHERE account_id=%s AND mode='submit' GROUP BY problem_id
        )
        SELECT t.catalog_version, tp.id AS topic, p.id AS problem, a.problem_id AS attempted, a.solved
        FROM catalog_read.tracks t LEFT JOIN catalog_read.topics tp ON tp.track_id=t.id
        LEFT JOIN catalog_read.track_problems p ON p.track_id=t.id AND p.topic_id=tp.id
        LEFT JOIN attempts a ON a.problem_id=p.id
        WHERE t.slug=%s ORDER BY tp.position,p.problem_position
    """, (owner, slug)).fetchall()
    if not rows:
        raise HTTPException(404)
    topics = {}
    items = []
    for row in rows:
        if row["topic"] is None:
            continue
        topic = topics.setdefault(row["topic"], {"topicId":row["topic"], "total":0, "solved":0})
        if row["problem"] is None:
            continue
        topic["total"] += 1
        if row["attempted"]:
            topic["solved"] += int(bool(row["solved"]))
            items.append({"problemId":row["problem"], "status":"solved" if row["solved"] else "attempted",
                          "bookmarked":False})
    return {"catalogVersion":rows[0]["catalog_version"], "total":sum(t["total"] for t in topics.values()),
            "solved":sum(t["solved"] for t in topics.values()), "starred":0, "topics":list(topics.values()),
            "items":items}
