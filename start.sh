#!/usr/bin/env sh
# macOS / Linux: run the website on http://localhost:8000
cd "$(dirname "$0")/backend" && . .venv/bin/activate && exec python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
