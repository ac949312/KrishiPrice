"""
Database engine, session factory, and Base model configured for MySQL (PyMySQL)
with cloud/Render SSL and connection-pool resilience.
"""

import ssl
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, declarative_base

from app.config import get_settings

settings = get_settings()


def _prepare_db_config(raw_url: str) -> tuple[str, dict]:
    """Normalize MySQL connection URLs (local or hosted cloud providers) for SQLAlchemy + PyMySQL."""
    url = raw_url.strip()
    if url.startswith("mysql://"):
        url = "mysql+pymysql://" + url[len("mysql://"):]
    elif url.startswith("mysql+mysqlconnector://"):
        url = "mysql+pymysql://" + url[len("mysql+mysqlconnector://"):]

    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        return url, {"check_same_thread": False}

    parsed = urlparse(url)
    qs = parse_qs(parsed.query)
    connect_args: dict = {}

    ssl_mode = (qs.pop("ssl-mode", [None])[0] or qs.pop("ssl_mode", [None])[0] or "").upper()
    if ssl_mode in {"REQUIRED", "VERIFY_CA", "VERIFY_IDENTITY"} or "aivencloud.com" in (parsed.hostname or "") or "tidbcloud.com" in (parsed.hostname or ""):
        ctx = ssl.create_default_context()
        if ssl_mode == "REQUIRED":
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
        connect_args["ssl"] = ctx

    if "charset" not in qs:
        qs["charset"] = ["utf8mb4"]

    clean_query = urlencode(qs, doseq=True)
    normalized_url = urlunparse(parsed._replace(query=clean_query))
    return normalized_url, connect_args


db_url, connect_args = _prepare_db_config(settings.DATABASE_URL)
is_sqlite = db_url.startswith("sqlite")

engine_kwargs = {
    "connect_args": connect_args,
    "echo": False,
}
if not is_sqlite:
    engine_kwargs.update({
        "pool_pre_ping": True,
        "pool_recycle": 280,
        "pool_size": 10,
        "max_overflow": 20,
    })

engine = create_engine(db_url, **engine_kwargs)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """FastAPI dependency — yields a database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
