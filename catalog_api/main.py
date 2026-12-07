"""Five public reads, each served from one PostgreSQL catalog snapshot."""

import hashlib
import os
import re
from collections.abc import Iterator, Mapping
from contextlib import asynccontextmanager
from typing import Annotated
from uuid import uuid4

import psycopg
from fastapi import APIRouter, Depends, FastAPI, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from psycopg.rows import dict_row
from starlette.exceptions import HTTPException

from . import cursors
from .body_limit import LearnerBodyLimit
from .callback_logs import CallbackExceptionBoundary, configure_uvicorn_logs
from .models import (
    Difficulty, Editorial, Error, ErrorEnvelope, Page, Problem, ProblemSummary,
    PublicModel, Track, TrackSummary,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.database_url = os.environ["CATALOG_DATABASE_URL"]
    app.state.cursor_secret = os.environ["CATALOG_CURSOR_SECRET"].encode()
    if not app.state.database_url or not app.state.cursor_secret:
        raise RuntimeError("CATALOG_DATABASE_URL and CATALOG_CURSOR_SECRET must be configured")
    yield


configure_uvicorn_logs()
app = FastAPI(title="Learning platform", version="1", lifespan=lifespan)
router = APIRouter(
    prefix="/api/v1",
    responses={
        304: {"description": "The cached representation is current"},
        404: {"model": ErrorEnvelope, "description": "Resource unavailable"},
        422: {"model": ErrorEnvelope, "description": "Invalid request"},
        503: {"model": ErrorEnvelope, "description": "Catalog unavailable"},
    },
)
page_errors = {
    400: {"model": ErrorEnvelope, "description": "Invalid cursor"},
    409: {"model": ErrorEnvelope, "description": "Catalog has changed"},
}


def snapshot(request: Request) -> Iterator[psycopg.Connection]:
    with psycopg.connect(request.app.state.database_url, row_factory=dict_row) as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        db.execute("SET LOCAL ROLE catalog_reader")
        yield db


Database = Annotated[psycopg.Connection, Depends(snapshot)]
Limit = Annotated[int, Query(ge=1, le=100)]
Slug = Annotated[str, Path(max_length=80, pattern=r"^[^\x00]+$")]
TitleQuery = Annotated[str, Query(max_length=200, pattern=r"^[^\x00]*$")]
TopicFilter = Annotated[str | None, Query(max_length=80, pattern=r"^[^\x00]*$")]


def error(status: int, code: str, message: str, headers: Mapping[str, str] | None = None) -> Response:
    payload = ErrorEnvelope(error=Error(code=code, message=message, request_id=uuid4()))
    return Response(payload.model_dump_json(by_alias=True), status, media_type="application/json",
                    headers={**(headers or {}), "Cache-Control": "no-store"})


@app.exception_handler(HTTPException)
async def http_error(_request: Request, exc: HTTPException):
    if exc.status_code == 404:
        return error(404, "not_found", "Resource unavailable.")
    code = exc.detail if isinstance(exc.detail, str) and re.fullmatch(r"[a-z][a-z_]{1,50}", exc.detail) else "invalid_request"
    messages = {
        "judge_unavailable": "No isolated worker is ready. Your draft is still available.",
        "quota_exceeded": "A run is pending or your run limit was reached. Try again shortly.",
        "revision_changed": "A newer exercise revision is available. Save your draft and reopen the exercise.",
        "idempotency_conflict": "This request key was already used for a different attempt.",
        "auth_unavailable": "Sign-in is temporarily unavailable.",
        "invalid_login": "This sign-in attempt could not be verified. Start sign-in again.",
        "csrf_failed": "Refresh your session before retrying this change.",
        "sign_in_required": "Sign in to use this feature.",
        "source_too_large": "The Python draft exceeds 32 KiB.",
        "draft_conflict": "The saved draft changed. Compare both versions before saving.",
    }
    return error(exc.status_code, code, messages.get(code, "Request unavailable."), headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, _exc: RequestValidationError):
    return error(422, "invalid_input", "One or more request parameters are invalid.")


@app.exception_handler(cursors.InvalidCursor)
async def invalid_cursor(_request: Request, _exc: cursors.InvalidCursor):
    return error(400, "invalid_cursor", "Invalid cursor for this request.")


@app.exception_handler(cursors.CatalogChanged)
async def changed_catalog(_request: Request, _exc: cursors.CatalogChanged):
    return error(409, "catalog_changed", "The catalog changed. Restart the list.")


@app.exception_handler(psycopg.Error)
async def db_error(_request: Request, _exc: psycopg.Error):
    return error(503, "catalog_unavailable", "The catalog is temporarily unavailable.")


def cached(request: Request, model: PublicModel, version: str | int = "") -> Response:
    body = model.model_dump_json(by_alias=True).encode()
    digest = hashlib.sha256(str(version).encode() + b"\0" + body).hexdigest()
    tag = f'"{digest}"'
    headers = {"ETag": tag, "Cache-Control": "public, no-cache"}
    for field in request.headers.getlist("if-none-match"):
        for candidate in field.split(","):
            if candidate.strip().removeprefix("W/") in ("*", tag):
                return Response(status_code=304, headers=headers)
    return Response(body, media_type="application/json", headers=headers)


def find_track(db: psycopg.Connection, slug: str) -> dict:
    row = db.execute(
        "SELECT id, slug, title, catalog_version FROM catalog_read.tracks WHERE slug = %s",
        (slug,),
    ).fetchone()
    if row is None:
        raise HTTPException(404)
    return row


@router.get("/tracks", response_model=Page[TrackSummary], responses=page_errors)
def tracks(request: Request, db: Database, limit: Limit = 25, cursor: str | None = None):
    # Any visible track change invalidates a continuing index page. Compute
    # the fingerprint and read the actual page in the same transaction.
    version = db.execute("""
        SELECT encode(sha256(convert_to(
            COALESCE(jsonb_agg(jsonb_build_array(id, slug, catalog_version)
                               ORDER BY slug)::text, '[]'), 'UTF8')), 'hex') AS version
        FROM catalog_read.tracks
    """).fetchone()["version"]
    binding = cursors.query_binding("tracks:slug:v1")
    secret = request.app.state.cursor_secret
    after = cursors.decode(secret, cursor, binding, version)[0] if cursor is not None else None
    rows = db.execute("""
        SELECT slug, title, problem_count
        FROM catalog_read.tracks
        WHERE (%(after)s::text IS NULL OR slug > %(after)s)
        ORDER BY slug LIMIT %(limit)s
    """, {"after": after, "limit": limit + 1}).fetchall()
    next_cursor = None
    if len(rows) > limit:
        next_cursor = cursors.encode(secret, binding, version, [rows[limit - 1]["slug"]])
    return cached(request, Page[TrackSummary](items=rows[:limit], next_cursor=next_cursor), version)


@router.get("/tracks/{slug}", response_model=Track)
def track(slug: Slug, request: Request, db: Database):
    row = find_track(db, slug)
    topics = db.execute("""
        SELECT id, slug, title, position, problem_count
        FROM catalog_read.topics WHERE track_id = %s ORDER BY position, id
    """, (row["id"],)).fetchall()
    edges = db.execute("""
        SELECT from_topic_id, to_topic_id FROM catalog_read.edges
        WHERE track_id = %s ORDER BY from_topic_id, to_topic_id
    """, (row["id"],)).fetchall()
    return cached(request, Track(**row, topics=topics, edges=edges))


@router.get("/tracks/{slug}/problems", response_model=Page[ProblemSummary], responses=page_errors)
def track_problems(slug: Slug, request: Request, db: Database, q: TitleQuery = "",
                   topic: TopicFilter = None, difficulty: Difficulty | None = None,
                   cursor: str | None = None, limit: Limit = 25):
    row = find_track(db, slug)
    version = row["catalog_version"]
    binding = cursors.query_binding("problems:topic_position,problem_position,id:v1",
                                    str(row["id"]), slug, q, topic, difficulty)
    secret = request.app.state.cursor_secret
    after = cursors.decode(secret, cursor, binding, version) if cursor is not None else (None, None, None)
    rows = db.execute("""
        SELECT id, slug, title, difficulty, topic_id, topic_position, problem_position
        FROM catalog_read.track_problems
        WHERE track_id = %(track_id)s
          AND strpos(lower(title), lower(%(q)s)) > 0
          AND (%(topic)s::text IS NULL OR topic_slug = %(topic)s)
          AND (%(difficulty)s::text IS NULL OR difficulty = %(difficulty)s)
          AND (%(tp)s::integer IS NULL OR (topic_position, problem_position, id)
               > (%(tp)s::integer, %(pp)s::integer, %(id)s::uuid))
        ORDER BY topic_position, problem_position, id LIMIT %(limit)s
    """, {"track_id": row["id"], "q": q, "topic": topic, "difficulty": difficulty,
          "tp": after[0], "pp": after[1], "id": after[2], "limit": limit + 1}).fetchall()
    next_cursor = None
    if len(rows) > limit:
        last = rows[limit - 1]
        position = [last["topic_position"], last["problem_position"], str(last["id"])]
        next_cursor = cursors.encode(secret, binding, version, position)
    return cached(request, Page[ProblemSummary](items=rows[:limit], next_cursor=next_cursor), version)


@router.get("/problems/{slug}", response_model=Problem)
def problem(slug: Slug, request: Request, db: Database):
    row = db.execute("""
        SELECT id, slug, revision_id, title, difficulty, statement_md, hints
        FROM catalog_read.problems WHERE slug = %s
    """, (slug,)).fetchone()
    if row is None:
        raise HTTPException(404)
    examples = db.execute("""
        SELECT id, input, expected FROM catalog_read.examples
        WHERE revision_id = %s ORDER BY position, id
    """, (row["revision_id"],)).fetchall()
    languages = db.execute("""
        SELECT language AS id, starter_source FROM catalog_read.languages
        WHERE revision_id = %s ORDER BY language
    """, (row["revision_id"],)).fetchall()
    return cached(request, Problem(**row, examples=examples, languages=languages))


@router.get("/problems/{slug}/editorial", response_model=Editorial)
def editorial(slug: Slug, request: Request, db: Database):
    row = db.execute(
        "SELECT revision_id, body_md FROM catalog_read.editorials WHERE slug = %s",
        (slug,),
    ).fetchone()
    if row is None:
        raise HTTPException(404)
    return cached(request, Editorial(**row))


app.include_router(router)

# Keep the accepted public catalog on its original read-only DB connection.
from . import auth, executions, learner

app.add_middleware(LearnerBodyLimit)
app.include_router(auth.router)
app.include_router(learner.router)
app.include_router(executions.router, prefix="/api/v1")


@app.middleware("http")
async def private_cache_policy(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/api/v1/session" or path.startswith(("/api/v1/auth/", "/api/v1/me/", "/api/v1/executions")):
        response.headers["Cache-Control"] = "private, no-store"
    return response


app.add_middleware(CallbackExceptionBoundary)
