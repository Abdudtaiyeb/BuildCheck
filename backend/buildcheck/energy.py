"""Constant-power phases. Limits refer to the stored energy side."""

from typing import Annotated

from pydantic import Field

from .base import Model, Positive

Amount = Annotated[float, Field(ge=0, le=1e8, strict=True)]
Efficiency = Annotated[float, Field(gt=0, le=1, strict=True)]


class Phase(Model):
    seconds: Positive | None = None
    load_w: Amount | None = None
    generation_w: Amount | None = None


class Battery(Model):
    capacity_wh: Positive | None = None
    initial_wh: Amount | None = None
    reserve_wh: Amount | None = None
    charge_limit_w: Amount | None = None
    discharge_limit_w: Amount | None = None
    charge_efficiency: Efficiency | None = None
    discharge_efficiency: Efficiency | None = None
    phases: list[Phase] = Field(max_length=32)


def estimate(plan):
    if not plan or not plan.phases:
        return {}, "UNKNOWN", "Add battery specifications and at least one phase."
    missing = [k for k, v in plan.model_dump().items() if v is None]
    for i, p in enumerate(plan.phases, 1):
        missing.extend(f"phase {i} {k}" for k, v in p.model_dump().items() if v is None)
    if missing:
        return {}, "UNKNOWN", "Missing " + ", ".join(missing)
    stored = plan.initial_wh
    if not plan.reserve_wh <= stored <= plan.capacity_wh:
        return {}, "FAIL", "Require reserve ≤ initial energy ≤ capacity."
    history = []
    demand = generated = unserved = curtailed = 0.0
    failed = []
    for i, p in enumerate(plan.phases, 1):
        hours = p.seconds / 3600
        demand += p.load_w * hours
        generated += p.generation_w * hours
        deficit = p.load_w - p.generation_w
        if deficit > 0:
            required = deficit * hours / plan.discharge_efficiency
            used = min(
                required, plan.discharge_limit_w * hours, stored - plan.reserve_wh
            )
            stored -= used
            shortage = (required - used) * plan.discharge_efficiency
            unserved += shortage
            if shortage > 1e-9:
                failed.append(str(i))
        else:
            available = -deficit * hours * plan.charge_efficiency
            accepted = min(
                available, plan.charge_limit_w * hours, plan.capacity_wh - stored
            )
            stored += accepted
            curtailed += (available - accepted) / plan.charge_efficiency
        history.append(stored)
    metrics = {
        "load_wh": demand,
        "generated_wh": generated,
        "unserved_wh": unserved,
        "curtailed_wh": curtailed,
        "phase_end_wh": history,
    }
    if failed:
        return (
            metrics,
            "FAIL",
            "Power limit or reserve prevents meeting load in phase(s) "
            + ", ".join(failed),
        )
    return (
        metrics,
        "CONDITIONAL",
        "Model covers entered average loads only. Verify peaks, wiring, actual capacity and temperature.",
    )
