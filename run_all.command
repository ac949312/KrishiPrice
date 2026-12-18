#!/bin/bash
cd "$(dirname "$0")"
ROOT_DIR="$(pwd)"

echo "Launching KrishiPrice Full-Stack Application..."

if ! lsof -i :8000 -sTCP:LISTEN >/dev/null 2>&1; then
    osascript -e "tell application \"Terminal\" to do script \"cd \\\"$ROOT_DIR/backend\\\" && ./run_backend.command\""
else
    echo "Backend is already running on port 8000."
fi

if ! lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
    osascript -e "tell application \"Terminal\" to do script \"cd \\\"$ROOT_DIR/frontend\\\" && ./run_frontend.command\""
else
    echo "Frontend is already running on port 5173."
fi

echo "Waiting for servers to come online..."
for i in {1..20}; do
    if curl -s http://localhost:5173 >/dev/null 2>&1 && curl -s http://localhost:8000/health >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

open "http://localhost:5173"
echo "KrishiPrice opened in your browser at http://localhost:5173"
