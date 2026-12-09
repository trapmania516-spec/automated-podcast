#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist
cp index.html styles.css app.js favicon.svg robots.txt dist/

python3 - <<'PY'
import json
import os
from pathlib import Path

settings = {
    "SUPABASE_URL": os.environ.get("SUPABASE_URL", ""),
    "SUPABASE_ANON_KEY": os.environ.get("SUPABASE_ANON_KEY", ""),
}
Path("dist/config.js").write_text(
    "window.WORKWELL_CONFIG = " + json.dumps(settings) + ";\n",
    encoding="utf-8",
)
PY

echo "Workwell static site prepared in dist/"
