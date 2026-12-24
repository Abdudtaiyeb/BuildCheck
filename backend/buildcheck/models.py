from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, model_validator

from .base import Model, Positive
from .energy import Battery

Name = Annotated[str, Field(min_length=1, max_length=80, pattern=r"^[^\s].*$")]


Discipline = Literal[
    "General",
    "Agricultural",
    "Aerospace",
    "Aerodynamics",
    "Automotive",
    "Electrical",
    "Electronics",
    "Manufacturing",
    "Marine",
    "Mechanical",
    "Renewable Energy",
    "Robotics",
]
ProjectType = Literal[
    "general",
    "rc-car",
    "rover",
    "quad",
    "arm",
    "pump",
    "conveyor",
    "kart",
    "irrigation",
    "boat",
    "solar-wing",
]


class Project(Model):
    name: Name
    # Legacy API key. Only this profile selects engine calculations.
    domain: Literal["generic", "rover"] = "generic"
    discipline: Discipline = "General"
    project_type: ProjectType = "general"

    @classmethod
    def from_record(cls, doc):
        return cls(
            name=doc["name"],
            domain=doc["domain"],
            discipline=doc.get("discipline", "General"),
            project_type=doc.get("project_type", "general"),
        )


class Port(Model):
    id: Name
    kind: Literal["power", "signal", "mechanical"]
    direction: Literal["in", "out"]
    voltage_v: Positive | None = None
    current_a: Positive | None = None
    max_v: Positive | None = None
    min_v: Positive | None = None
    protocol: Literal["I2C", "UART", "SPI", "GPIO"] | None = None
    address: int | None = Field(default=None, strict=True, ge=8, le=119)

    @model_validator(mode="after")
    def operating_range(self):
        if self.min_v is not None and (
            self.kind != "power"
            or self.direction != "in"
            or (self.max_v is not None and self.min_v > self.max_v)
        ):
            raise ValueError("Use a power input minimum at or below the maximum")
        if self.protocol and self.kind != "signal":
            raise ValueError("Protocol requires a signal port")
        if self.address is not None and (
            self.protocol != "I2C" or self.direction != "in"
        ):
            raise ValueError("Address requires an I2C input")
        return self


class Position(Model):
    x: float = Field(ge=-1e6, le=1e6)
    y: float = Field(ge=-1e6, le=1e6)


class CatalogSource(Model):
    key: Name
    version: int = Field(gt=0, strict=True)


Price = Annotated[float, Field(ge=0, le=1e10, strict=True)]


class Node(Model):
    cost_inr: Price | None = None
    source_note: Name | None = None
    based_on: CatalogSource | None = None
    position: Position | None = None
    id: Name
    label: Name
    ports: list[Port] = Field(default_factory=list, max_length=32)
    mass_kg: Positive | None = None
    capabilities: list[Name] = Field(default_factory=list, max_length=32)


class Component(Model):
    key: Name
    part: Node

    @model_validator(mode="after")
    def distinct(self):
        if len({p.id for p in self.part.ports}) != len(self.part.ports):
            raise ValueError("Duplicate catalog port")
        return self


class Endpoint(Model):
    node: Name
    port: Name


class Edge(Model):
    source: Endpoint
    target: Endpoint


class Design(Model):
    budget_inr: Price | None = None
    wheel_radius_m: Positive | None = None
    loaded_rpm: Positive | None = None
    incline_deg: Annotated[float, Field(ge=0, lt=90, strict=True)] | None = None
    battery: Battery | None = None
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


class Provenance(Model):
    method: Literal["csv", "manual", "marker", "mixed"]
    reference_m: Positive | None = None
    span_px: float | None = Field(default=None, strict=True, ge=10, le=1e6)
    setup: Name | None = None

    @model_validator(mode="after")
    def calibration(self):
        for field in (self.reference_m, self.span_px):
            if (self.method == "csv") != (field is None):
                raise ValueError(
                    "Only video trials require reference length and pixel span"
                )
        return self


class TrialInput(Model):
    csv: str = Field(max_length=100000)
    provenance: Provenance
