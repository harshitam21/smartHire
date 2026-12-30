"""Shared Redis client, JSON caching helpers, and health check utilities."""

import json
import logging
from typing import Any, Optional

import redis

from app.core.config import settings

logger = logging.getLogger(__name__)

_client: Optional[redis.Redis] = None
_client_url: Optional[str] = None


def get_redis_client() -> redis.Redis:
    """Return a lazily initialized thread-safe Redis client singleton."""
    global _client, _client_url
    url = (settings.REDIS_URL or "redis://localhost:6379/0").strip()
    if _client is None or _client_url != url:
        _client = redis.Redis.from_url(
            url,
            decode_responses=True,
            socket_connect_timeout=2.0,
            socket_timeout=2.0,
        )
        _client_url = url
    return _client


def ping_redis() -> bool:
    """Return True when Redis responds to PING, False otherwise."""
    try:
        return bool(get_redis_client().ping())
    except Exception as exc:
        logger.warning("Redis ping failed: %s", exc)
        return False


def cache_get_json(key: str) -> Optional[Any]:
    """Fetch and deserialize a cached JSON payload from Redis."""
    try:
        raw = get_redis_client().get(key)
        if raw is None:
            return None
        return json.loads(raw)
    except Exception as exc:
        logger.warning("Redis GET failed for key '%s': %s", key, exc)
        return None


def cache_set_json(key: str, value: Any, ttl_seconds: int = 300) -> bool:
    """Serialize and store a JSON value in Redis with an expiration TTL."""
    try:
        payload = json.dumps(value, default=str)
        get_redis_client().setex(key, max(1, int(ttl_seconds)), payload)
        return True
    except Exception as exc:
        logger.warning("Redis SETEX failed for key '%s': %s", key, exc)
        return False


def cache_delete(*keys: str) -> int:
    """Delete one or more exact keys from Redis."""
    clean_keys = [k for k in keys if k]
    if not clean_keys:
        return 0
    try:
        return int(get_redis_client().delete(*clean_keys))
    except Exception as exc:
        logger.warning("Redis DELETE failed for keys %s: %s", clean_keys, exc)
        return 0


def cache_delete_prefix(prefix: str) -> int:
    """Delete all keys matching a prefix using non-blocking SCAN."""
    try:
        client = get_redis_client()
        keys = list(client.scan_iter(match=f"{prefix}*"))
        if not keys:
            return 0
        return int(client.delete(*keys))
    except Exception as exc:
        logger.warning("Redis SCAN/DELETE failed for prefix '%s': %s", prefix, exc)
        return 0
