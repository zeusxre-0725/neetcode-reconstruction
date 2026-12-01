"""Public wire types. Database rows only contribute the fields declared here."""

from typing import Generic, Literal, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, JsonValue
from pydantic.alias_generators import to_camel


class PublicModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


Item = TypeVar("Item")
Difficulty = Literal["easy", "medium", "hard"]


class Page(PublicModel, Generic[Item]):
    items: list[Item]
    next_cursor: str | None


class TrackSummary(PublicModel):
    slug: str
    title: str
    problem_count: int


class Topic(TrackSummary):
    id: UUID
    position: int


class Edge(PublicModel):
    from_topic_id: UUID
    to_topic_id: UUID


class Track(PublicModel):
    slug: str
    title: str
    catalog_version: int
    topics: list[Topic]
    edges: list[Edge]


class ProblemSummary(PublicModel):
    id: UUID
    slug: str
    title: str
    difficulty: Difficulty
    topic_id: UUID


class Example(PublicModel):
    id: UUID
    input: JsonValue
    expected: JsonValue


class Language(PublicModel):
    id: str
    starter_source: str


class Problem(PublicModel):
    id: UUID
    slug: str
    revision_id: UUID
    title: str
    difficulty: Difficulty
    statement_md: str
    hints: list[str]
    examples: list[Example]
    languages: list[Language]


class Editorial(PublicModel):
    revision_id: UUID
    body_md: str


class Error(PublicModel):
    code: str
    message: str
    request_id: UUID


class ErrorEnvelope(PublicModel):
    error: Error
