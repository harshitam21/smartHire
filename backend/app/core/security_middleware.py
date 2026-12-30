"""HTTP security headers and Redis-backed authentication rate-limiting middleware."""

import logging
import time
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings
from app.core.redis_client import get_redis_client

logger = logging.getLogger(__name__)

_RATE_LIMITED_AUTH_PATHS = (
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/google",
    "/api/v1/auth/oauth2",
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach standard browser hardening headers to all API responses."""

    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(self), microphone=(self)")

        forwarded_proto = request.headers.get("x-forwarded-proto", "")
        if settings.ENVIRONMENT == "production" or forwarded_proto == "https" or request.url.scheme == "https":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )
        return response


class AuthRateLimitMiddleware(BaseHTTPMiddleware):
    """Redis sorted-set sliding-window rate limiter for credential and OAuth endpoints."""

    def __init__(
        self,
        app,
        max_requests: int | None = None,
        window_seconds: int = 60,
        enforce_in_test: bool = False,
        key_prefix: str = "ratelimit:auth",
    ):
        super().__init__(app)
        self.max_requests = max_requests if max_requests is not None else settings.AUTH_RATE_LIMIT_PER_MINUTE
        self.window_seconds = window_seconds
        self.enforce_in_test = enforce_in_test
        self.key_prefix = key_prefix

    @staticmethod
    def _client_ip(request: Request) -> str:
        xff = request.headers.get("x-forwarded-for", "").strip()
        if xff:
            return xff.split(",")[0].strip()
        return request.client.host if request.client else "unknown"

    async def dispatch(self, request: Request, call_next) -> Response:
        if (
            request.method == "POST"
            and request.url.path in _RATE_LIMITED_AUTH_PATHS
            and (self.enforce_in_test or settings.ENVIRONMENT != "test")
        ):
            now = time.time()
            cutoff = now - self.window_seconds
            redis_key = f"{self.key_prefix}:{self._client_ip(request)}:{request.url.path}"
            try:
                client = get_redis_client()
                pipe = client.pipeline(transaction=True)
                pipe.zremrangebyscore(redis_key, "-inf", cutoff)
                pipe.zcard(redis_key)
                pipe.zrange(redis_key, 0, 0, withscores=True)
                _, current_count, oldest = pipe.execute()

                if current_count >= self.max_requests:
                    oldest_ts = oldest[0][1] if oldest else now
                    retry_after = max(1, int(self.window_seconds - (now - oldest_ts)))
                    return JSONResponse(
                        status_code=429,
                        content={"detail": "Too many authentication attempts. Please try again shortly."},
                        headers={"Retry-After": str(retry_after)},
                    )

                member = f"{now}:{uuid.uuid4().hex}"
                write_pipe = client.pipeline(transaction=True)
                write_pipe.zadd(redis_key, {member: now})
                write_pipe.expire(redis_key, self.window_seconds + 5)
                write_pipe.execute()
            except Exception as exc:
                logger.warning("Redis rate limiter unavailable: %s", exc)
                return JSONResponse(
                    status_code=503,
                    content={"detail": "Authentication rate-limit service (Redis) is unavailable."},
                )

        return await call_next(request)
