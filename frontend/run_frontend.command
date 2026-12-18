#!/bin/bash
cd "$(dirname "$0")"

echo "Starting KrishiPrice Frontend (React + Vite)..."

if [ ! -d "node_modules" ]; then
    echo "node_modules not found. Installing npm dependencies..."
    npm install
fi

echo "Frontend available at http://localhost:5173"
npm run dev
