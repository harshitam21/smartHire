import importlib.util
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings


def _normalize_database_url(url: str) -> str:
    """Validate PostgreSQL connection URL and use psycopg v3 driver when psycopg2 is absent."""
    normalized = (url or "").strip()
    if normalized.startswith("postgres://"):
        normalized = "postgresql://" + normalized[len("postgres://"):]
    if not normalized.startswith("postgresql"):
        raise ValueError(
            f"Unsupported DATABASE_URL '{normalized}'. SmartHire AI requires PostgreSQL (postgresql://...)."
        )
    if normalized.startswith("postgresql://"):
        has_psycopg2 = importlib.util.find_spec("psycopg2") is not None
        has_psycopg3 = importlib.util.find_spec("psycopg") is not None
        if not has_psycopg2 and has_psycopg3:
            normalized = "postgresql+psycopg://" + normalized[len("postgresql://"):]
    return normalized


DATABASE_URL = _normalize_database_url(settings.DATABASE_URL)

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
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
    with engine.begin() as conn:
        conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS attempt_history JSON DEFAULT '[]'")
        conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS video_recording_path VARCHAR(500)")
        conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS recording_duration_seconds INTEGER DEFAULT 0")
