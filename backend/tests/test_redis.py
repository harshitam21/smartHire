"""Tests for Redis connectivity, JSON caching, invalidation, and health reporting."""

import uuid

from app.core.redis_client import (
    cache_delete,
    cache_delete_prefix,
    cache_get_json,
    cache_set_json,
    ping_redis,
)
from app.core.security import create_access_token, get_password_hash
from app.models.user import User, UserRole


def test_redis_ping_and_json_cache_helpers():
    assert ping_redis() is True
    prefix = f"test:cache:{uuid.uuid4().hex}:"
    k1 = f"{prefix}one"
    k2 = f"{prefix}two"
    try:
        assert cache_set_json(k1, {"score": 92.5, "ok": True}, ttl_seconds=60) is True
        assert cache_set_json(k2, [1, 2, 3], ttl_seconds=60) is True
        assert cache_get_json(k1) == {"score": 92.5, "ok": True}
        assert cache_delete(k1) == 1
        assert cache_get_json(k1) is None
        assert cache_delete_prefix(prefix) == 1
        assert cache_get_json(k2) is None
    finally:
        cache_delete_prefix(prefix)


def test_health_reports_redis_connected(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["redis"] == "connected"


def test_template_and_admin_settings_cache_invalidation(client, db_session):
    # Clear shared cache keys before exercising end-to-end cache behavior
    cache_delete("interviews:templates", "admin:settings", "admin:metrics")

    admin_user = User(
        email=f"redis_admin_{uuid.uuid4().hex[:8]}@smarthire.ai",
        hashed_password=get_password_hash("Password123!"),
        full_name="Redis Admin",
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(admin_user)
    db_session.commit()
    db_session.refresh(admin_user)
    admin_token = create_access_token(subject=admin_user.id, role=admin_user.role.value)
    headers = {"Authorization": f"Bearer {admin_token}"}

    # First list populates Redis cache
    first = client.get("/api/v1/interviews/templates", headers=headers)
    assert first.status_code == 200
    assert cache_get_json("interviews:templates") is not None

    # Creating a template invalidates the cached list
    created = client.post(
        "/api/v1/interviews/templates",
        headers=headers,
        json={
            "title": "Redis Cache Check Track",
            "interview_type": "technical",
            "difficulty": "mid",
            "domain": "Backend",
            "duration_minutes": 25,
            "questions": [{"id": 1, "question": "Explain Redis TTL eviction policies.", "expected_keywords": ["lru", "ttl"]}],
        },
    )
    assert created.status_code == 201
    assert cache_get_json("interviews:templates") is None

    # Re-fetching caches the new template
    refetched = client.get("/api/v1/interviews/templates", headers=headers)
    assert any(t["title"] == "Redis Cache Check Track" for t in refetched.json())
    assert any(t["title"] == "Redis Cache Check Track" for t in cache_get_json("interviews:templates"))

    # Deleting invalidates cache again
    deleted = client.delete(f"/api/v1/interviews/templates/{created.json()['id']}", headers=headers)
    assert deleted.status_code == 200
    assert cache_get_json("interviews:templates") is None

    # Settings read caches; PUT updates and refreshes cache
    s_get = client.get("/api/v1/admin/settings", headers=headers)
    assert s_get.status_code == 200
    assert cache_get_json("admin:settings") is not None

    s_put = client.put(
        "/api/v1/admin/settings",
        headers=headers,
        json={
            "scoring_weights": {
                "communication": 0.25,
                "confidence": 0.25,
                "technical": 0.35,
                "professionalism": 0.15,
            }
        },
    )
    assert s_put.status_code == 200
    assert cache_get_json("admin:settings")["scoring_weights"]["technical"] == 0.35

    cache_delete("interviews:templates", "admin:settings", "admin:metrics")
