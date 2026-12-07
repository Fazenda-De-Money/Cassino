#!/usr/bin/env bash
set -euo pipefail

LAB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export DISPLAY="${DISPLAY:-:0}"
cd "$LAB_DIR/vendor/fortune-tiger-sim"
exec "$LAB_DIR/.venv/bin/python" "$LAB_DIR/vendor/fortune-tiger-sim/main.py"
