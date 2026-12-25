import importlib.util
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings


def _normalize_database_url(url: str) -> str:
    """Ensure postgresql:// uses psycopg v3 driver when psycopg2 is not installed."""
    normalized = (url or "").strip()
    if normalized.startswith("postgres://"):
        normalized = "postgresql://" + normalized[len("postgres://"):]
    if normalized.startswith("postgresql://"):
        has_psycopg2 = importlib.util.find_spec("psycopg2") is not None
        has_psycopg3 = importlib.util.find_spec("psycopg") is not None
        if not has_psycopg2 and has_psycopg3:
            normalized = "postgresql+psycopg://" + normalized[len("postgresql://"):]
    return normalized


DATABASE_URL = _normalize_database_url(settings.DATABASE_URL)

# Adjust connection args for SQLite vs PostgreSQL
connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=True
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def init_db():
    # Import all models to ensure they are registered with Base metadata
    import app.models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    if DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(interview_sessions)").fetchall()]
            if cols and "attempt_history" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN attempt_history JSON DEFAULT '[]'")
            if cols and "video_recording_path" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN video_recording_path VARCHAR(500)")
            if cols and "recording_duration_seconds" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN recording_duration_seconds INTEGER DEFAULT 0")
    elif DATABASE_URL.startswith("postgresql"):
        with engine.begin() as conn:
            conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS attempt_history JSON DEFAULT '[]'")
            conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS video_recording_path VARCHAR(500)")
            conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS recording_duration_seconds INTEGER DEFAULT 0")
