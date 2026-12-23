"""Run with PYTHONPATH=backend and a fresh output path. No database access."""

import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from buildcheck.engine import analyze, evaluate
from buildcheck.templates import EXAMPLES

GUIDE = "BuildCheck_Template_Guide.md"
INTRO = """# BuildCheck V2 · Ten engineering labs

Start with **RC Car** for voltage limits or **Robotic Arm** for shared current. Each project has an intentional fault in R1, a one-field correction in R2 and two synthetic trials in R2. The examples use illustrative costs in Indian rupees and assumed ratings. Never wire the failing example.

## Try a lab

1. Run the demo. In the updated source app, open **Projects → Engineering templates**, choose a lab and select **Create editable copy**. In the original V2 app, unzip the kit and use **Projects → Import project copy** with one file from `projects/`. Both methods create a separate project and open R2.
2. Select **History → Revision history → R1**. Run checks and find the single failure. Switch to **R2** in History and run checks again. Compare the saved outcomes under History.
3. In R2, open **Experiments**. Select one recent trial and click **Open recorded trial**. Select the other trial as the baseline. For a positive change, open the longer path and select the shorter baseline. Older builds identify trials by time and ID. Check the displayed baseline distance to distinguish them.
4. Try changing a value on R2 and save R3. Run checks and compare again. Export your copy before closing a temporary demo if you want to keep it.

**Reading the results.** Every R2 has zero FAIL and zero UNKNOWN on the checks it runs. CONDITIONAL marks assumptions such as steady wheel speed or average phase power. TEST_REQUIRED includes capability tags and signal labels. PASS applies only to the checked quantity. No design has been physically validated.

The phase loads and generation are entered independently of the graph. Editing a component does not recalculate the phase plan. Charge and discharge efficiencies are both 90%. All trial coordinates are synthetic metres sampled every 0.5 s for 2 s with 100% coverage and zero gap time. B travels 10% farther than A. These are marker traces, independent of the design predictions. Raw samples are included in `trials/`.

## Answer key
"""


def describe(item):
    project = item.history.project
    old, new = item.history.revisions
    a, b = [evaluate(s.design, project.domain == "rover") for s in (old, new)]
    failures = [f for f in a["findings"] if f["status"] == "FAIL"]
    if len(failures) != 1 or b["counts"]["FAIL"] or b["counts"]["UNKNOWN"]:
        raise ValueError(f"Review example {item.slug}")
    f = failures[0]
    design = new.design
    metrics = b["metrics"]

    def trial(raw):
        result = analyze(raw, capture=True)
        return f"{result['distance_m']:.5g} m at {result['mean_speed_m_s']:.5g} m/s"

    lines = [
        f"### {project.name} · `{item.slug}.json`",
        "",
        item.fields,
        "",
        f"- **R1 failure** · `{f['rule']}` · {f['evidence']}",
        f"- **R2 change** · {item.lesson}",
        f"- **R2 checks** · {b['counts']['PASS']} PASS · {b['counts']['CONDITIONAL']} CONDITIONAL · {b['counts']['TEST_REQUIRED']} TEST_REQUIRED",
        f"- **Mass and cost** · {metrics['mass_kg']:.3g} / {design.mass_limit_kg:g} kg · ₹{metrics['known_cost_inr']:,.0f} / ₹{design.budget_inr:,.0f}",
        f"- **Stored energy** · {design.battery.initial_wh:g} Wh at start → "
        + " → ".join(f"{v:.3f} Wh" for v in metrics["phase_end_wh"]),
    ]
    if project.domain == "rover":
        lines.append(
            f"- **No-slip estimate** · {metrics['ideal_speed_m_s']:.3f} m/s · total steady wheel torque {metrics['total_wheel_torque_nm']:.4f} N·m"
        )
    lines.extend(
        [
            f"- **{item.marker}** · A {trial(new.trials[0])} · B {trial(new.trials[1])}",
            f"- **Scope** · {item.limits}",
            "",
        ]
    )
    return "\n".join(lines)


def export(destination):
    guide = INTRO + "\n" + "\n".join(map(describe, EXAMPLES))
    destination.mkdir()
    (destination / GUIDE).write_text(guide, encoding="utf-8")
    with ZipFile(
        destination / "BuildCheck_Engineering_Templates.zip",
        "x",
        compression=ZIP_DEFLATED,
    ) as kit:
        kit.writestr(GUIDE, guide)
        for item in EXAMPLES:
            kit.writestr(f"projects/{item.slug}.json", item.archive().model_dump_json())
            for letter, raw in zip("AB", item.history.revisions[1].trials, strict=True):
                kit.writestr(f"trials/{item.slug}-{letter}.csv", raw)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    export(parser.parse_args().destination)
