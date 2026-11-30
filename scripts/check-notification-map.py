#!/usr/bin/env python3
"""Fail when a workflow has no failure alert or no row in docs/notifications.md.

Rule set on 30 November 2026: IT alerts go to admin@, day-to-day notices to
arthur.laudrain@, and nothing fails silently. Every workflow in
.github/workflows/ other than the alarm itself must be listed in
failure-alarm.yml (by its `name:`) and have a row in docs/notifications.md
(by its file name). Run by the Build sanity workflow.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORKFLOWS = ROOT / ".github" / "workflows"
ALARM = WORKFLOWS / "failure-alarm.yml"
DOC = ROOT / "docs" / "notifications.md"


def workflow_name(path):
    m = re.search(r"^name:\s*(.+?)\s*$", path.read_text(encoding="utf-8"), re.M)
    return m.group(1).strip("'\"") if m else None


def alarm_list():
    text = ALARM.read_text(encoding="utf-8")
    block = re.search(r"workflows:\n((?:\s+- .+\n)+)", text)
    if not block:
        sys.exit("failure-alarm.yml: no workflows: list found")
    return {line.strip()[2:].strip().strip("'\"") for line in block.group(1).splitlines()}


def main():
    listed = alarm_list()
    doc = DOC.read_text(encoding="utf-8")
    errors = []
    for path in sorted(WORKFLOWS.glob("*.yml")):
        if f"`{path.name}`" not in doc:
            errors.append(f"{path.name}: no row in docs/notifications.md")
        if path == ALARM:
            continue
        name = workflow_name(path)
        if not name:
            errors.append(f"{path.name}: no name: line")
        elif name not in listed:
            errors.append(f"{path.name}: \"{name}\" is not in failure-alarm.yml, so its failures reach nobody")
    for name in sorted(listed):
        if not any(workflow_name(p) == name for p in WORKFLOWS.glob("*.yml")):
            errors.append(f"failure-alarm.yml lists \"{name}\", which no workflow is called")
    if errors:
        print("Notification map check failed (docs/notifications.md):")
        print("\n".join(f"- {e}" for e in errors))
        return 1
    print(f"Notification map: {len(list(WORKFLOWS.glob('*.yml')))} workflows, each with an alert and a row.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
