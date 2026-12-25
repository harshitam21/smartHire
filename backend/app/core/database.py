from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings

# Adjust connection args for SQLite vs PostgreSQL
connect_args = {}
if settings.DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

engine = create_engine(
    settings.DATABASE_URL,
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
    if settings.DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = [row[1] for row in conn.exec_driver_sql("PRAGMA table_info(interview_sessions)").fetchall()]
            if cols and "attempt_history" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN attempt_history JSON DEFAULT '[]'")
            if cols and "video_recording_path" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN video_recording_path VARCHAR(500)")
            if cols and "recording_duration_seconds" not in cols:
                conn.exec_driver_sql("ALTER TABLE interview_sessions ADD COLUMN recording_duration_seconds INTEGER DEFAULT 0")
