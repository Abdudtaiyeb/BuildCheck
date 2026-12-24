"""Synthetic classroom examples. Both revisions use the normal portable project schema."""

from dataclasses import dataclass
from typing import get_args

from .models import Design, Discipline, Node, Port, Position, Project, Provenance
from .portable import LEGACY_FIELDS, Archive, History, Snapshot, digest


@dataclass(frozen=True)
class Example:
    slug: str
    fields: str
    lesson: str
    limits: str
    marker: str
    history: History

    def preview(self):
        return {
            "slug": self.slug,
            "name": self.history.project.name,
            "fields": self.fields,
            "discipline": self.history.project.discipline,
            "project_type": self.history.project.project_type,
            "profile": self.history.project.domain,
            "lesson": self.lesson,
            "limits": self.limits,
            "marker": self.marker,
            "parts": [n.label for n in self.history.revisions[1].design.nodes],
        }

    def archive(self):
        payload = self.history.model_dump_json()
        return Archive(payload=payload, sha256=digest(payload))


def rail(volts, amps):
    return Port(
        id="rail", direction="out", kind="power", voltage_v=volts, current_a=amps
    )


def supply(low, high, amps):
    return Port(
        id="supply", direction="in", kind="power", min_v=low, max_v=high, current_a=amps
    )


def signal(direction, protocol, address=None):
    return Port(
        id="bus", direction=direction, kind="signal", protocol=protocol, address=address
    )


def shaft(direction):
    return Port(id="shaft", direction=direction, kind="mechanical")


def part(key, label, kg, inr, *ports, tag=None):
    return Node(
        id=key,
        label=label,
        mass_kg=kg,
        cost_inr=inr,
        ports=list(ports),
        capabilities=[tag] if tag else [],
        source_note="Synthetic classroom specification",
    )


def link(a, b):
    def endpoint(value):
        node, port = value.split(".")
        return {"node": node, "port": port}

    return {"source": endpoint(a), "target": endpoint(b)}


def storage(capacity, initial, reserve, limit, *phases):
    return {
        "capacity_wh": capacity,
        "initial_wh": initial,
        "reserve_wh": reserve,
        "charge_limit_w": limit / 2,
        "discharge_limit_w": limit,
        "charge_efficiency": 0.9,
        "discharge_efficiency": 0.9,
        "phases": [
            {"seconds": t, "load_w": w, "generation_w": g} for t, w, g in phases
        ],
    }


def trace(mm):
    """Four half-second intervals in a fixed, straight marker lane."""
    return "t_s,x_m,y_m\n" + "".join(
        f"{i / 2},{mm * i / 4000:.6f},0\n" for i in range(5)
    )


def example(
    slug,
    name,
    fields,
    lesson,
    limits,
    marker,
    mm,
    *,
    parts,
    links,
    mass,
    budget,
    requirement,
    battery,
    fault,
    wheels=None,
):
    # Keep labels and IDs identical across revisions so differences remain inspectable.
    for i, p in enumerate(parts):
        x, y = [(0, 0), (310, 0), (620, 0), (310, 280), (620, 280)][i]
        p.position = Position(x=x, y=y)
    motion = {}
    if wheels:
        radius, rpm, slope, coefficient = wheels
        motion = {
            "wheel_radius_m": radius,
            "loaded_rpm": rpm,
            "incline_deg": slope,
            "rolling_coefficient": coefficient,
        }
    design = dict(
        expected_head=None,
        nodes=[n.model_dump() for n in parts],
        connections=[link(*ends) for ends in links],
        mass_limit_kg=mass,
        budget_inr=budget,
        required_capabilities=[requirement],
        battery=battery,
        **motion,
    )
    corrected = Design.model_validate(design)
    # Apply one intentional error to a separate plain copy, then validate its schema too.
    raw = corrected.model_dump()
    path, value = fault
    target = raw
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    initial = Design.model_validate(raw)
    setup = Provenance(method="csv", setup=f"Synthetic • {marker}")
    return Example(
        slug,
        fields,
        lesson,
        limits,
        marker,
        History(
            format="buildcheck-1",
            project=Project(
                name=name,
                domain="rover" if wheels else "generic",
                discipline="Manufacturing"
                if slug == "conveyor"
                else fields.split(" · ")[0],
                project_type=slug,
            ),
            revisions=[
                Snapshot(design=initial, trials=[]),
                Snapshot(
                    design=corrected,
                    trials=[trace(mm), trace(mm * 1.1)],
                    provenance=[setup, setup],
                ),
            ],
        ),
    )


EXAMPLES = (
    example(
        "rc-car",
        "RC Car",
        "Electrical · Mechanical · Electronics",
        "Raise the regulated rail from 5 to 7.2 V to meet the drive’s 6 V minimum.",
        "Steady wheel speed only. Steering, traction and radio performance need separate tests.",
        "Car chassis on a straight strip",
        1200,
        parts=[
            part("pack", "Battery and regulator", 0.24, 950, rail(7.2, 4)),
            part("motor", "Drive module", 0.18, 800, supply(6, 9, 2.4), shaft("out")),
            part("frame", "Chassis and wheels", 0.42, 1050, shaft("in"), tag="rolling"),
            part("radio", "Receiver and steering", 0.08, 650, supply(4.5, 8, 0.4)),
        ],
        links=[
            ("pack.rail", "motor.supply"),
            ("motor.shaft", "frame.shaft"),
            ("pack.rail", "radio.supply"),
        ],
        mass=1.1,
        budget=4000,
        requirement="rolling",
        wheels=(0.032, 180, 2, 0.025),
        battery=storage(16, 14, 3, 25, (60, 2, 0), (600, 16, 0)),
        fault=(("nodes", 0, "ports", 0, "voltage_v"), 5),
    ),
    example(
        "rover",
        "Obstacle-Avoiding Rover",
        "Robotics · Electronics · Mechanical",
        "Change the second I2C sensor address from 41 to 42 decimal on the shared bus.",
        "Check configurable addresses on hardware. No obstacle detection or avoidance behavior is simulated.",
        "Rover on a level test lane",
        600,
        parts=[
            part("pack", "Battery and 5 V supply", 0.25, 900, rail(5, 4)),
            part(
                "hub",
                "Sensor hub",
                0.06,
                500,
                supply(4.8, 5.2, 0.2),
                signal("out", "I2C"),
            ),
            part(
                "left",
                "Left proximity sensor",
                0.02,
                400,
                supply(4.5, 5.5, 0.06),
                signal("in", "I2C", 41),
                tag="proximity",
            ),
            part("base", "Wheeled drive base", 0.65, 1800, supply(4.5, 6, 2.5)),
            part(
                "right",
                "Right proximity sensor",
                0.02,
                400,
                supply(4.5, 5.5, 0.06),
                signal("in", "I2C", 42),
            ),
        ],
        links=[
            ("pack.rail", key + ".supply") for key in ("hub", "base", "left", "right")
        ]
        + [("hub.bus", "left.bus"), ("hub.bus", "right.bus")],
        mass=1.3,
        budget=4500,
        requirement="proximity",
        wheels=(0.03, 110, 0, 0.04),
        battery=storage(12, 10, 2, 18, (90, 1.5, 0), (900, 10, 0)),
        fault=(("nodes", 4, "ports", 1, "address"), 41),
    ),
    example(
        "quad",
        "Mini Quadcopter Drone",
        "Aerospace · Electrical · Electronics",
        "Substitute a 0.12 kg display frame for the 0.25 kg frame to stay within 0.4 kg.",
        "Stationary classroom mock-up with dummy rotor discs. No propulsion, flight dynamics or airworthiness assessment.",
        "Display stand slider",
        90,
        parts=[
            part("pack", "5 V display supply", 0.1, 850, rail(5, 1.5)),
            part("board", "Static exhibit lighting", 0.04, 450, supply(4.5, 5.5, 0.6)),
            part("frame", "Four-arm display frame", 0.12, 900, shaft("out")),
            part(
                "meter",
                "Digital balance display",
                0.05,
                600,
                supply(4.8, 5.2, 0.15),
                tag="mass indication",
            ),
            part("discs", "Four inert rotor discs", 0.04, 200, shaft("in")),
        ],
        links=[
            ("pack.rail", "board.supply"),
            ("pack.rail", "meter.supply"),
            ("frame.shaft", "discs.shaft"),
        ],
        mass=0.4,
        budget=3500,
        requirement="mass indication",
        battery=storage(8, 7, 1, 6, (120, 1, 0), (900, 3, 0)),
        fault=(("nodes", 2, "mass_kg"), 0.25),
    ),
    example(
        "arm",
        "Robotic Arm",
        "Robotics · Mechanical · Electronics",
        "Replace the 2 A supply with a 3 A supply for two loads drawing 2.4 A together.",
        "Peak and stall current, joint torque, reach and pinch hazards need independent assessment.",
        "Arm tip along a ruler",
        180,
        parts=[
            part("pack", "Regulated battery supply", 0.35, 1250, rail(6, 3)),
            part("base", "Base actuator", 0.24, 900, supply(5, 7, 1.4), shaft("out")),
            part("link", "Shoulder link", 0.15, 500, shaft("in")),
            part("joint", "Elbow actuator", 0.15, 850, supply(5, 7, 1), shaft("out")),
            part(
                "tip",
                "Lightweight tool link",
                0.1,
                350,
                shaft("in"),
                tag="articulation",
            ),
        ],
        links=[
            ("pack.rail", "base.supply"),
            ("base.shaft", "link.shaft"),
            ("pack.rail", "joint.supply"),
            ("joint.shaft", "tip.shaft"),
        ],
        mass=1.2,
        budget=4500,
        requirement="articulation",
        battery=storage(18, 16, 3, 18, (60, 2, 0), (600, 12, 0)),
        fault=(("nodes", 0, "ports", 0, "current_a"), 2),
    ),
    example(
        "pump",
        "Solar Water Pump",
        "Renewable Energy · Electrical · Mechanical",
        "Start with 16 Wh instead of 5 Wh so the shaded phase can maintain the 4 Wh reserve.",
        "Generation is an assumed phase input. No irradiance forecast, hydraulic head or flow model.",
        "Float on a horizontal tank gauge",
        120,
        parts=[
            part("sun", "Regulated solar panel", 0.9, 1900, rail(15, 2)),
            part(
                "store",
                "Solar charger and battery",
                0.8,
                2200,
                supply(13, 18, 1.6),
                rail(12, 2),
            ),
            part("pump", "Water pump", 0.45, 1100, supply(10, 14, 1.5), shaft("out")),
            part(
                "pipe",
                "Impeller and tubing",
                0.25,
                350,
                shaft("in"),
                tag="water transfer",
            ),
        ],
        links=[
            ("sun.rail", "store.supply"),
            ("store.rail", "pump.supply"),
            ("pump.shaft", "pipe.shaft"),
        ],
        mass=3,
        budget=6000,
        requirement="water transfer",
        battery=storage(24, 16, 4, 24, (600, 12, 18), (1800, 15, 0)),
        fault=(("battery", "initial_wh"), 5),
    ),
    example(
        "conveyor",
        "Mini Conveyor Belt",
        "Mechanical · Electrical · Manufacturing",
        "Choose a GPIO counter input to match the gate’s GPIO output instead of UART.",
        "Verify signal timing, belt slip, guarding and throughput separately.",
        "Parcel on a short belt",
        360,
        parts=[
            part("pack", "12 V mobile supply", 0.6, 1600, rail(12, 3)),
            part("motor", "Geared motor", 0.45, 900, supply(10, 14, 1.5), shaft("out")),
            part("belt", "Belt and rollers", 1.2, 2000, shaft("in"), tag="transport"),
            part(
                "gate",
                "Optical gate",
                0.08,
                450,
                supply(10, 15, 0.1),
                signal("out", "GPIO"),
            ),
            part(
                "count",
                "Parcel counter",
                0.12,
                750,
                supply(9, 14, 0.2),
                signal("in", "GPIO"),
            ),
        ],
        links=[
            ("pack.rail", "motor.supply"),
            ("motor.shaft", "belt.shaft"),
            ("pack.rail", "gate.supply"),
            ("pack.rail", "count.supply"),
            ("gate.bus", "count.bus"),
        ],
        mass=3,
        budget=6500,
        requirement="transport",
        battery=storage(36, 30, 6, 30, (300, 3, 0), (1800, 17, 0)),
        fault=(("nodes", 4, "ports", 1, "protocol"), "UART"),
    ),
    example(
        "kart",
        "Mini Electric Go-Kart",
        "Automotive · Mechanical · Electrical",
        "Use the ₹1,800 chassis quote instead of ₹3,000 to keep the scale model below ₹6,000.",
        "Unoccupied tabletop model only. Braking, structural loads and ride safety are outside this model.",
        "Kart on a straight ramp",
        1500,
        parts=[
            part("pack", "Scale kart battery", 0.65, 1800, rail(12, 5)),
            part(
                "motor",
                "Geared drive unit",
                0.5,
                1700,
                supply(10, 14, 3.5),
                shaft("out"),
            ),
            part(
                "kart",
                "Scale chassis and wheels",
                1.25,
                1800,
                shaft("in"),
                tag="rolling",
            ),
            part("meter", "Battery gauge", 0.05, 250, supply(9, 15, 0.1)),
        ],
        links=[
            ("pack.rail", "motor.supply"),
            ("motor.shaft", "kart.shaft"),
            ("pack.rail", "meter.supply"),
        ],
        mass=3,
        budget=6000,
        requirement="rolling",
        wheels=(0.05, 160, 3, 0.035),
        battery=storage(48, 40, 8, 55, (120, 2, 0), (1200, 32, 0)),
        fault=(("nodes", 2, "cost_inr"), 3000),
    ),
    example(
        "irrigation",
        "Automatic Irrigation System",
        "Agricultural · Electronics · Mechanical",
        "Add the missing soil moisture capability to the probe after confirming its specification.",
        "A capability label requires physical verification. Moisture thresholds, watering schedules and crop needs are untested.",
        "Water level indicator on a scale",
        48,
        parts=[
            part("pack", "Regulated field supply", 0.28, 850, rail(5, 2)),
            part(
                "probe",
                "Soil probe",
                0.06,
                300,
                supply(4.5, 5.5, 0.05),
                signal("out", "GPIO"),
                tag="soil moisture",
            ),
            part(
                "timer",
                "Timer and indicator",
                0.08,
                450,
                supply(4.8, 5.2, 0.15),
                signal("in", "GPIO"),
            ),
            part(
                "valve", "Water valve", 0.14, 650, supply(4.5, 5.5, 0.8), shaft("out")
            ),
            part("feed", "Valve stem and feed line", 0.12, 200, shaft("in")),
        ],
        links=[
            ("pack.rail", "probe.supply"),
            ("pack.rail", "timer.supply"),
            ("probe.bus", "timer.bus"),
            ("pack.rail", "valve.supply"),
            ("valve.shaft", "feed.shaft"),
        ],
        mass=1,
        budget=2800,
        requirement="soil moisture",
        battery=storage(14, 12, 2, 8, (3600, 0.5, 0), (300, 4, 0)),
        fault=(("nodes", 1, "capabilities"), []),
    ),
    example(
        "boat",
        "RC Boat",
        "Marine · Mechanical · Electrical · Electronics",
        "Lower the shared rail from 9 to 7.2 V to protect the receiver with an 8 V ceiling.",
        "Check waterproofing, stability, buoyancy and propulsion separately. Marker speed is synthetic.",
        "Hull marker on a tank ruler",
        800,
        parts=[
            part("pack", "Regulated battery pack", 0.28, 1300, rail(7.2, 4)),
            part("drive", "Marine motor", 0.19, 1050, supply(6, 10, 2.6), shaft("out")),
            part(
                "hull",
                "Hull and shaft assembly",
                0.52,
                1500,
                shaft("in"),
                tag="flotation",
            ),
            part("radio", "Radio receiver", 0.06, 650, supply(5, 8, 0.2)),
        ],
        links=[
            ("pack.rail", "drive.supply"),
            ("drive.shaft", "hull.shaft"),
            ("pack.rail", "radio.supply"),
        ],
        mass=1.3,
        budget=5000,
        requirement="flotation",
        battery=storage(22, 19, 4, 25, (120, 1, 0), (900, 15, 0)),
        fault=(("nodes", 0, "ports", 0, "voltage_v"), 9),
    ),
    example(
        "solar-wing",
        "Solar-Powered Adaptive-Wing UAV Aircraft",
        "Aerospace · Aerodynamics · Mechanical · Electrical · Renewable Energy · Electronics",
        "Replace the 4 W storage module with an 8 W module for a 6 W shaded bench load at 90% efficiency.",
        "Static wing exhibit only. No lift, drag, flight endurance, actuation logic or airworthiness checks.",
        "Wing sample on a manual bench slide",
        64,
        parts=[
            part("sun", "Regulated solar film", 0.11, 1900, rail(9, 1.5)),
            part(
                "store",
                "Buffer and regulator",
                0.22,
                1400,
                supply(8, 12, 1.2),
                rail(5, 2),
            ),
            part("meter", "Instrument display", 0.12, 950, supply(4.8, 5.2, 1.2)),
            part("frame", "Manual hinge fixture", 0.3, 850, shaft("out")),
            part(
                "panel",
                "Flexible wing sample",
                0.18,
                1200,
                shaft("in"),
                tag="manual flex",
            ),
        ],
        links=[
            ("sun.rail", "store.supply"),
            ("store.rail", "meter.supply"),
            ("frame.shaft", "panel.shaft"),
        ],
        mass=1.1,
        budget=7000,
        requirement="manual flex",
        battery=storage(12, 8, 2, 8, (600, 4, 7), (600, 6, 0)),
        fault=(("battery", "discharge_limit_w"), 4),
    ),
)
BY_SLUG = {example.slug: example for example in EXAMPLES}

# Recognize only byte-identical V2 kit payloads. Never infer a type from a user name.
ORIGINAL_KITS = {
    digest(item.history.model_dump_json(exclude=LEGACY_FIELDS)): item
    for item in EXAMPLES
}


def project_options():
    types = [
        {
            "id": "general",
            "label": "General / custom",
            "discipline": "General",
            "profile": "generic",
        }
    ]
    for item in EXAMPLES:
        p = item.history.project
        label = {
            "quad": "Mini Quadcopter · bench display",
            "solar-wing": "Solar Adaptive Wing · bench display",
            "kart": "Mini Electric Go-Kart · scale model",
        }.get(item.slug, p.name)
        types.append(
            {
                "id": p.project_type,
                "label": label,
                "discipline": p.discipline,
                "profile": p.domain,
            }
        )
    return {"disciplines": get_args(Discipline), "types": types}
