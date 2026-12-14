#!/usr/bin/python3
import json
from pathlib import Path

lines = Path(__file__).with_name("todo.txt").read_text(encoding="utf-8").splitlines()
items = [{"title": line.strip()} for line in lines if line.strip()][:8]
print(json.dumps({"label": "To do", "items": items}))
