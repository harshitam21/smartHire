"""Security tests for runtime secret validation, headers, CORS, and auth rate limiting."""

import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security_middleware import AuthRateLimitMiddleware, SecurityHeadersMiddleware


def test_production_rejects_placeholder_secret():
    s = Settings(ENVIRONMENT="production", SECRET_KEY="supersecretjwtkey_change_for_production_env_smarthire_2026")
    with pytest.raises(RuntimeError, match="Insecure SECRET_KEY"):
        s.validate_runtime_security()

    s_short = Settings(ENVIRONMENT="production", SECRET_KEY="too-short")
    with pytest.raises(RuntimeError, match="Insecure SECRET_KEY"):
        s_short.validate_runtime_security()

    s_valid = Settings(ENVIRONMENT="production", SECRET_KEY="a" * 48)
    s_valid.validate_runtime_security()


def test_security_headers_and_cors(client):
    res = client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert res.headers.get("permissions-policy") == "camera=(self), microphone=(self)"
    assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.get("/health", headers={"Origin": "https://evil.example.com"})
    assert blocked.status_code == 200
    assert "access-control-allow-origin" not in blocked.headers


def test_auth_rate_limit_blocks_excess_login_attempts():
    from app.core.redis_client import cache_delete_prefix

    prefix = f"ratelimit:test:{uuid.uuid4().hex}"
    mini_app = FastAPI()
    mini_app.add_middleware(SecurityHeadersMiddleware)
    mini_app.add_middleware(
        AuthRateLimitMiddleware,
        max_requests=3,
        window_seconds=60,
        enforce_in_test=True,
        key_prefix=prefix,
    )

    @mini_app.post("/api/v1/auth/login")
    def _login():
        return {"ok": True}

    try:
        with TestClient(mini_app) as test_client:
            for _ in range(3):
                ok_resp = test_client.post("/api/v1/auth/login")
                assert ok_resp.status_code == 200
            limited = test_client.post("/api/v1/auth/login")
            assert limited.status_code == 429
            assert "retry-after" in limited.headers
    finally:
        cache_delete_prefix(prefix)
