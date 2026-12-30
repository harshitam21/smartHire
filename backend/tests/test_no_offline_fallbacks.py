import io
import pytest

from app.core.config import settings
from app.services.interview_generator import generate_interview_questions
from app.services.resume_parser import parse_resume
from app.services.scoring_engine import compute_session_scores


@pytest.mark.no_llm_mock
def test_services_fail_loudly_without_offline_fallbacks(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
        generate_interview_questions("technical", "mid", "Backend", num_questions=3)

    resume_file = tmp_path / "sample.txt"
    resume_file.write_text("Jane Doe\nSkills: Python, FastAPI, PostgreSQL\nExperience: 2 years\n")
    with pytest.raises(RuntimeError, match="Gemini or Groq"):
        parse_resume(str(resume_file))

    with pytest.raises(RuntimeError, match="GEMINI_API_KEY or GROQ_API_KEY"):
        compute_session_scores(
            [{"id": 1, "question": "Explain Redis caching.", "expected_keywords": ["redis"]}],
            [{"question_id": 1, "answer_text": "Redis stores hot key-value data in memory to lower latency."}],
            interview_type="technical",
        )


@pytest.mark.no_llm_mock
def test_api_endpoints_return_503_when_llm_keys_missing(client, monkeypatch):
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    reg = client.post(
        "/api/v1/auth/register",
        json={"email": "nofallback@smarthire.ai", "password": "Password123!", "full_name": "No Fallback", "role": "candidate"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    q_resp = client.post(
        "/api/v1/interviews/generate-questions",
        headers=headers,
        json={"interview_type": "technical", "difficulty": "mid", "domain": "Backend", "num_questions": 2},
    )
    assert q_resp.status_code == 503

    r_resp = client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("cv.txt", io.BytesIO(b"Jane Doe\nSkills: Python, FastAPI, PostgreSQL\n"), "text/plain")},
    )
    assert r_resp.status_code == 503

    tmpl_user = client.post(
        "/api/v1/auth/register",
        json={"email": "nofallback_rec@smarthire.ai", "password": "Password123!", "full_name": "Recruiter", "role": "recruiter"},
    )
    rec_headers = {"Authorization": f"Bearer {tmpl_user.json()['access_token']}"}
    tmpl = client.post(
        "/api/v1/interviews/templates",
        headers=rec_headers,
        json={
            "title": "No Fallback Template",
            "interview_type": "technical",
            "difficulty": "mid",
            "domain": "Backend",
            "duration_minutes": 20,
            "questions": [{"id": 1, "question": "Explain PostgreSQL indexing.", "expected_keywords": ["btree"]}],
        },
    ).json()

    sess = client.post(
        "/api/v1/interviews/sessions",
        headers=headers,
        json={"title": "Template Session", "template_id": tmpl["id"], "interview_type": "technical", "difficulty": "mid"},
    ).json()
    sid = sess["id"]

    reply_resp = client.post(
        f"/api/v1/interviews/sessions/{sid}/ai-reply",
        headers=headers,
        json={"question": "Explain PostgreSQL indexing.", "user_message": "B-Tree indexes speed up lookups."},
    )
    assert reply_resp.status_code == 503

    client.post(
        f"/api/v1/interviews/sessions/{sid}/answer",
        headers=headers,
        json={"question_id": 1, "answer_text": "B-Tree indexes speed up range and equality queries."},
    )
    complete_resp = client.post(f"/api/v1/interviews/sessions/{sid}/complete", headers=headers)
    assert complete_resp.status_code == 503


@pytest.mark.no_llm_mock
def test_question_generator_falls_back_to_lighter_model_and_redacts_key(monkeypatch):
    import httpx
    from app.services import interview_generator

    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-secret-key-12345")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "", raising=False)
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

    called_urls = []

    class _FakeResp:
        def __init__(self, status_code, payload, url):
            self.status_code = status_code
            self._payload = payload
            self.request = httpx.Request("POST", url)

        def raise_for_status(self):
            if self.status_code >= 400:
                raise httpx.HTTPStatusError(
                    f"Server error '{self.status_code}' for url '{self.request.url}'",
                    request=self.request,
                    response=httpx.Response(self.status_code, request=self.request),
                )

        def json(self):
            return self._payload

    class _FakeClient:
        def __init__(self, timeout=None):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, json=None, headers=None):
            called_urls.append(url)
            if "gemini-2.5-flash:" in url:
                return _FakeResp(503, {}, url)
            return _FakeResp(
                200,
                {
                    "candidates": [
                        {
                            "content": {
                                "parts": [
                                    {
                                        "text": '[{"question": "Why would you use a Python set over a list for token lookups?", "category": "Data Structures", "difficulty": "entry", "expected_keywords": ["hashing", "O(1)"], "tips": "Compare lookup complexity."}]'
                                    }
                                ]
                            }
                        }
                    ]
                },
                url,
            )

    monkeypatch.setattr(interview_generator.httpx, "Client", _FakeClient)
    qs = generate_interview_questions("technical", "entry", "Python Developer", num_questions=1)
    assert len(qs) == 1
    assert "gemini-2.5-flash-lite" in qs[0]["source"]
    assert any("gemini-2.5-flash:" in u for u in called_urls)
    assert any("gemini-2.5-flash-lite:" in u for u in called_urls)
    assert "test-secret-key-12345" not in interview_generator._redact_api_key("url?key=test-secret-key-12345")
