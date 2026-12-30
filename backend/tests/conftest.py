import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, DATABASE_URL as APP_DATABASE_URL, _normalize_database_url, get_db
from app.main import app


def _resolve_test_database_url() -> str:
    explicit = os.getenv("TEST_DATABASE_URL", "").strip()
    if explicit:
        return _normalize_database_url(explicit)
    url = make_url(APP_DATABASE_URL)
    return url.set(database="smarthire_test").render_as_string(hide_password=False)


TEST_DATABASE_URL = _resolve_test_database_url()


def _ensure_test_database_exists() -> None:
    url = make_url(TEST_DATABASE_URL)
    db_name = url.database
    if not db_name:
        return
    admin_url = url.set(database="postgres").render_as_string(hide_password=False)
    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": db_name},
            ).scalar()
            if not exists:
                conn.exec_driver_sql(f'CREATE DATABASE "{db_name}"')
    finally:
        admin_engine.dispose()


_ensure_test_database_exists()
test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    """Recreate all tables once per session using an isolated PostgreSQL test database."""
    import app.models  # noqa: F401
    from app.core.config import settings
    from app.core.redis_client import get_redis_client

    prev_redis_url = settings.REDIS_URL
    settings.REDIS_URL = os.getenv("TEST_REDIS_URL", "redis://localhost:6379/15")
    try:
        get_redis_client().flushdb()
    except Exception:
        pass

    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    yield
    try:
        get_redis_client().flushdb()
    except Exception:
        pass
    settings.REDIS_URL = prev_redis_url
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture()
def db_session(setup_test_db):
    """Yield a fresh SQLAlchemy session against the PostgreSQL test database."""
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_session):
    """TestClient wired to the isolated PostgreSQL test database."""
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=True) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def mock_llm_providers(request, monkeypatch):
    """Mock external LLM calls for deterministic offline CI; opt out with @pytest.mark.no_llm_mock."""
    if request.node.get_closest_marker("no_llm_mock"):
        return

    from app.services import interview_generator, resume_parser, scoring_engine

    def _mock_generate_questions(
        interview_type: str,
        difficulty: str,
        domain: str,
        skills=None,
        candidate_summary=None,
        num_questions: int = 5,
        interview_source: str = "role_based",
        previous_questions=None,
    ):
        itype = (interview_type or "technical").lower()
        source_kind = "resume_based" if (interview_source or "").lower() == "resume_based" else "role_based"
        mode = interview_generator.get_interview_mode(itype)
        skill_hint = (skills[0] if (source_kind == "resume_based" and skills) else domain) or "systems"
        pools = {
            "technical": [
                (f"How have you applied {skill_hint} in {domain} and handled architectural trade-offs?", "Core Technical", [skill_hint.lower(), "architecture", "trade-offs"]),
                (f"How would you design a scalable database schema and indexing strategy for {domain}?", "Data & Systems", ["schema", "indexing", "pooling"]),
                ("How do you isolate latency regressions and invalidate distributed caches safely?", "Reliability", ["caching", "observability", "retries"]),
                ("How do you enforce authentication, authorization, and validation across APIs?", "Security", ["authentication", "authorization", "validation"]),
                ("How do you structure modular services and automated tests before deployment?", "Testing & Design", ["modularity", "testing", "ci/cd"]),
            ],
            "aptitude": [
                ("An API's p95 latency doubled while CPU stayed at 25%. Walk through your deduction.", "Analytical Deduction", ["hypothesis", "locks", "elimination"]),
                ("Find the top 10 frequent entries in 100 GB of logs using 4 GB of RAM.", "Quantitative Estimation", ["partitioning", "hashing", "memory"]),
                ("Three servers fail independently at 2%, 3%, and 5%. Estimate 2-of-3 availability.", "Probability & Logic", ["probability", "redundancy", "edge case"]),
                ("With an 85% cache hit rate (2 ms hit, 42 ms miss), what is average latency?", "Quantitative Problem Solving", ["weighted average", "latency", "ratio"]),
                ("Clock A gains 3 min/hr and Clock B loses 2 min/hr. When are they 1 hour apart?", "Logical Reasoning", ["relative rate", "difference", "logic"]),
            ],
            "hr": [
                ("How do you respond ethically if asked to hide a risk to meet a launch deadline?", "Workplace Ethics & Integrity", ["honesty", "transparency", "integrity"]),
                ("Describe receiving critical feedback that felt unfair and how you reacted.", "Personality, Humility & EQ", ["humility", "empathy", "coachability"]),
                (f"What personal values guide your work in {domain}?", "Values & Alignment", ["values", "respect", "accountability"]),
                ("How do you stay empathetic and calm with a sharply contrasting working style?", "Emotional Intelligence", ["empathy", "patience", "listening"]),
                ("What steps do you take if a teammate takes credit or skips a privacy rule?", "Ethical Courage", ["fairness", "privacy", "courage"]),
            ],
            "behavioral": [
                ("Tell me about a mistake that affected others and how you owned it honestly.", "Ethical Accountability (STAR)", ["honesty", "ownership", "transparency"]),
                ("Describe an ethical dilemma where speaking up felt uncomfortable.", "Ethical Courage (STAR)", ["integrity", "ethics", "fairness"]),
                ("Share a time you supported a teammate struggling under pressure.", "Empathy & EQ (STAR)", ["empathy", "support", "listening"]),
                ("Describe resolving a heated disagreement without ego.", "Humility & Conflict (STAR)", ["humility", "compromise", "respect"]),
                ("Share a time you protected sensitive data or refused a shortcut.", "Personal Integrity (STAR)", ["integrity", "privacy", "responsibility"]),
            ],
            "comprehensive": [
                (f"How have you applied {skill_hint} to solve a production bottleneck?", "Core Technical", [skill_hint.lower(), "architecture", "performance"]),
                ("Tell me about a mistake you owned honestly under pressure.", "Ethical Accountability (STAR)", ["honesty", "ownership", "result"]),
                ("How do you respond ethically when asked to ship with a known risk?", "Workplace Ethics", ["transparency", "integrity", "escalation"]),
                ("With 85% cache hits (2 ms) and 15% misses (42 ms), estimate effective latency.", "Analytical Reasoning", ["weighted average", "latency"]),
                ("How do you enforce least-privilege access control across APIs?", "Security", ["authorization", "validation"]),
            ],
        }
        chosen = pools.get(itype, pools["technical"])[:num_questions]
        return [
            {
                "id": i,
                "question": q_text,
                "category": cat,
                "difficulty": difficulty,
                "expected_keywords": kws,
                "tips": "Be concrete and structured.",
                "interview_type": itype,
                "interview_mode": mode,
                "interview_source": source_kind,
                "source": "Gemini AI (mock)",
                "time_limit_seconds": 120,
            }
            for i, (q_text, cat, kws) in enumerate(chosen, start=1)
        ]

    def _mock_parse_resume(raw_text: str, pdf_path=None):
        baseline = resume_parser._fallback_parse_resume(raw_text)
        return {
            "skills": baseline["skills"],
            "technologies": baseline["technologies"],
            "experience_years": baseline["experience_years"],
            "experience_details": baseline["experience_details"],
            "education": baseline["education"],
            "summary": baseline["summary"],
        }

    def _mock_evaluate_semantically(items, interview_type="technical"):
        out = {}
        for item in items:
            ans = (item.get("answer_text") or "").strip()
            qid = int(item["question_id"])
            if scoring_engine._is_non_substantive_answer(ans):
                out[qid] = {
                    "technical_score": 2.0,
                    "communication_score": 5.0,
                    "professionalism_score": 5.0,
                    "ethics_score": 5.0,
                    "empathy_score": 5.0,
                    "personality_traits": [],
                    "reasoning": "Response lacks substantive content.",
                }
            else:
                out[qid] = {
                    "technical_score": 82.0,
                    "communication_score": 84.0,
                    "professionalism_score": 85.0,
                    "ethics_score": 86.0,
                    "empathy_score": 82.0,
                    "personality_traits": ["Accountable", "Empathetic"],
                    "reasoning": "Clear, structured, and substantive answer.",
                }
        return out

    monkeypatch.setattr(interview_generator, "generate_questions_with_gemini", _mock_generate_questions)
    monkeypatch.setattr(resume_parser, "_parse_resume_with_gemini", _mock_parse_resume)
    monkeypatch.setattr(scoring_engine, "_evaluate_answers_semantically", _mock_evaluate_semantically)
