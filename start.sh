#!/bin/sh
# Startet die Toolloop Web-App lokal: http://localhost:8000
# Beim ersten Start wird eine Python-Umgebung angelegt und die Pakete installiert.
set -e
cd "$(dirname "$0")"
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt
exec .venv/bin/uvicorn backend.main:app --reload --port 8000
