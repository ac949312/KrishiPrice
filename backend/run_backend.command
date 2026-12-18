#!/bin/bash
cd "$(dirname "$0")"

echo "Starting KrishiPrice Backend (MySQL + FastAPI + ML Engine)..."

# Start project-local MySQL 9.7 if port 3306 is not already listening
if ! lsof -i :3306 -sTCP:LISTEN >/dev/null 2>&1; then
    if [ -x "/usr/local/mysql/bin/mysqld" ]; then
        DATA_DIR="$(pwd)/.mysql_data"
        mkdir -p "$DATA_DIR"
        if [ ! -d "$DATA_DIR/mysql" ]; then
            echo "Initializing local MySQL database..."
            /usr/local/mysql/bin/mysqld --no-defaults --initialize-insecure --datadir="$DATA_DIR" --basedir=/usr/local/mysql
        fi
        echo "Starting local MySQL server on 127.0.0.1:3306..."
        /usr/local/mysql/bin/mysqld --no-defaults --basedir=/usr/local/mysql --datadir="$DATA_DIR" --bind-address=127.0.0.1 --port=3306 --socket="$DATA_DIR/mysql.sock" --pid-file="$DATA_DIR/mysql.pid" --mysqlx=OFF >/tmp/krishiprice_mysql.log 2>&1 &
        for i in {1..15}; do
            if lsof -i :3306 -sTCP:LISTEN >/dev/null 2>&1; then
                break
            fi
            sleep 1
        done
    else
        echo "Warning: MySQL is not listening on port 3306. Ensure DATABASE_URL points to a running MySQL server."
    fi
fi

if [ ! -d "venv" ]; then
    echo "Virtual environment not found. Creating venv and installing dependencies..."
    python3 -m venv venv
    ./venv/bin/python -m pip install -r requirements.txt
fi

source venv/bin/activate

echo "Backend API running at http://localhost:8000 (Docs: http://localhost:8000/docs)"
./venv/bin/python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
