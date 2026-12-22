from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

Name = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[^\s].*$")]
Positive = Annotated[float, Field(gt=0, le=1e8, strict=True)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Project(Model):
    name: Name
    domain: Literal["generic", "rover"] = "generic"


class Port(Model):
    id: Name
    kind: Literal["power", "signal", "mechanical"]
    direction: Literal["in", "out"]
    voltage_v: Positive | None = None
    max_v: Positive | None = None


class Position(Model):
    x: float = Field(ge=-1e6, le=1e6)
    y: float = Field(ge=-1e6, le=1e6)


class Node(Model):
    position: Position | None = None
    id: Name
    label: Name
    ports: list[Port] = Field(default_factory=list, max_length=32)
    mass_kg: Positive | None = None
    capabilities: list[Name] = Field(default_factory=list, max_length=32)


class Endpoint(Model):
    node: Name
    port: Name


class Edge(Model):
    source: Endpoint
    target: Endpoint


class Design(Model):
    expected_head: UUID | None
    nodes: list[Node] = Field(max_length=200)
    connections: list[Edge] = Field(max_length=500)
    required_capabilities: list[Name] = Field(default_factory=list, max_length=32)
    mass_limit_kg: Positive | None = None
    rolling_coefficient: Annotated[float, Field(gt=0, le=1, strict=True)] | None = None

    @model_validator(mode="after")
    def unique_ids(self):
        for items in [self.nodes, *(n.ports for n in self.nodes)]:
            if len({i.id for i in items}) != len(items):
                raise ValueError("Duplicate node or port")
        return self
