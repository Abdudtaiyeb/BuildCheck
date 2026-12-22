"""Pure checks on a single saved snapshot. SI units throughout."""

import csv
import io
import math

from .energy import estimate
from .models import Design


def evaluate(design: Design, rover: bool):
    findings = []

    def note(rule, status, evidence):
        findings.append({"rule": rule, "status": status, "evidence": evidence})

    ports = {(n.id, p.id): p for n in design.nodes for p in n.ports}
    connected = set()
    loads = {}
    labels = {n.id: n.label for n in design.nodes}
    if not design.nodes:
        note("graph", "UNKNOWN", "Add components")
    for i, e in enumerate(design.connections):
        source = (e.source.node, e.source.port)
        target = (e.target.node, e.target.port)
        a, b = ports.get(source), ports.get(target)
        label = f"connection {i + 1}: {labels.get(source[0], '?')} / {source[1]} → {labels.get(target[0], '?')} / {target[1]}"
        if (
            not a
            or not b
            or source[0] == target[0]
            or (a.direction, b.direction) != ("out", "in")
            or a.kind != b.kind
        ):
            note("wiring", "FAIL", label + ": check endpoints, direction and kind")
            continue
        if target in connected:
            note("wiring", "FAIL", label + ": input already connected")
            continue
        connected.add(target)
        if a.kind == "power":
            loads.setdefault(source, []).append(b.current_a)
            if a.voltage_v is None or b.max_v is None:
                note(
                    "max_voltage",
                    "UNKNOWN",
                    label + ": supply voltage and input ceiling required",
                )
            else:
                note(
                    "max_voltage",
                    "FAIL" if a.voltage_v > b.max_v else "PASS",
                    f"{label}: {a.voltage_v:g} V against {b.max_v:g} V maximum",
                )
    for source, amps in loads.items():
        limit = ports[source].current_a
        known = math.fsum(value for value in amps if value is not None)
        prefix = f"{labels[source[0]]} / {source[1]}: "
        if (
            limit is not None
            and known > limit
            and not math.isclose(known, limit, rel_tol=1e-12)
        ):
            note(
                "current",
                "FAIL",
                prefix + f"at least {known:g} A exceeds {limit:g} A output rating",
            )
        elif limit is None or None in amps:
            note(
                "current",
                "UNKNOWN",
                prefix + "enter the output rating and each connected input demand",
            )
        else:
            note(
                "current",
                "PASS",
                prefix + f"{known:g} A combined against {limit:g} A rating",
            )
    for key, p in ports.items():
        if p.direction == "in" and key not in connected:
            note("wiring", "UNKNOWN", f"Unconnected input {labels[key[0]]} / {key[1]}")
    tags = {c for n in design.nodes for c in n.capabilities}
    for tag in design.required_capabilities:
        note(
            "capability",
            "TEST_REQUIRED" if tag in tags else "FAIL",
            tag + (": verify physically" if tag in tags else ": missing"),
        )
    mass = (
        math.fsum(n.mass_kg for n in design.nodes)
        if design.nodes and all(n.mass_kg for n in design.nodes)
        else None
    )
    metrics = {"mass_kg": mass}
    if mass is None:
        note("mass", "UNKNOWN", "Enter all component masses")
    elif design.mass_limit_kg:
        note(
            "mass",
            "PASS" if mass <= design.mass_limit_kg else "FAIL",
            f"{mass:g} kg against {design.mass_limit_kg:g} kg limit",
        )
    known = math.fsum(n.cost_inr for n in design.nodes if n.cost_inr is not None)
    complete = bool(design.nodes) and all(n.cost_inr is not None for n in design.nodes)
    metrics["known_cost_inr"] = (
        known if any(n.cost_inr is not None for n in design.nodes) else None
    )
    if (
        design.budget_inr is not None
        and known > design.budget_inr
        and not math.isclose(known, design.budget_inr, rel_tol=1e-12)
    ):
        note(
            "budget",
            "FAIL",
            f"Known items already cost ₹{known:.2f} against ₹{design.budget_inr:.2f}",
        )
    elif not complete or design.budget_inr is None:
        note(
            "budget",
            "UNKNOWN",
            "Enter every item price and budget in INR, including taxes and delivery.",
        )
    else:
        note(
            "budget",
            "PASS",
            f"Entered total ₹{known:.2f} within ₹{design.budget_inr:.2f}",
        )
    if rover:
        c = design.rolling_coefficient
        radius = design.wheel_radius_m
        rpm = design.loaded_rpm
        angle = math.radians(design.incline_deg or 0)
        speed = math.tau * radius * rpm / 60 if radius and rpm else None
        rolling = mass * 9.80665 * c * math.cos(angle) if mass and c else None
        grade = mass * 9.80665 * math.sin(angle) if mass else None
        torque = (rolling + grade) * radius if rolling is not None and radius else None
        metrics.update(
            rolling_force_n=rolling,
            grade_force_n=grade,
            ideal_speed_m_s=speed,
            total_wheel_torque_nm=torque,
        )
        if speed is None:
            note("speed", "UNKNOWN", "Supply wheel radius and loaded wheel RPM.")
        else:
            note(
                "speed",
                "CONDITIONAL",
                f"{speed:.4g} m/s assumes steady loaded RPM and no slip.",
            )
        if torque is None:
            note(
                "rolling",
                "UNKNOWN",
                "Enter all masses, rolling coefficient and radius. Blank slope assumes level ground.",
            )
        else:
            note(
                "rolling",
                "CONDITIONAL",
                f"Total steady wheel torque at {design.incline_deg or 0:g}° uphill. Excludes acceleration, drag and drivetrain losses.",
            )
    energy, status, reason = estimate(design.battery)
    metrics.update(energy)
    note("battery", status, reason)
    counts = {
        s: sum(f["status"] == s for f in findings)
        for s in ("FAIL", "UNKNOWN", "CONDITIONAL", "TEST_REQUIRED", "PASS")
    }
    return {"engine": "1.0", "counts": counts, "metrics": metrics, "findings": findings}


def analyze(raw, *, capture=False):
    samples = []
    rows = csv.reader(io.StringIO(raw), strict=True)
    if next(rows, None) != ["t_s", "x_m", "y_m"]:
        raise ValueError("Expected t_s,x_m,y_m")
    previous = None
    length = elapsed = missing = 0.0
    count = 0
    for count, row in enumerate(rows, 1):
        try:
            t, x, y = map(float, row)
            if (
                not all(math.isfinite(v) and abs(v) <= 1e9 for v in (t, x, y))
                or t < 0
                or (previous and t <= previous[0])
            ):
                raise ValueError
        except ValueError:
            raise ValueError(
                f"Invalid coordinates or timestamp at row {count + 1}"
            ) from None
        if capture:
            samples.append([t, x, y])
        if previous:
            dt = t - previous[0]
            if dt > 1:
                missing += dt
            else:
                elapsed += dt
                length += math.hypot(x - previous[1], y - previous[2])
        previous = (t, x, y)
    if count < 2:
        raise ValueError("Need at least two samples")
    return {
        **(
            {"trace": samples, "mean_speed_m_s": length / elapsed if elapsed else None}
            if capture
            else {}
        ),
        "samples": count,
        "distance_m": length if elapsed else None,
        "observed_s": elapsed,
        "gap_s": missing,
    }
