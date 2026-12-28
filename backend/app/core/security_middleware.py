"""HTTP security headers and authentication endpoint rate-limiting middleware."""

from collections import defaultdict, deque
import time
from typing import Deque, Dict

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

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
    """In-memory sliding-window rate limiter for credential and OAuth endpoints."""

    def __init__(self, app, max_requests: int | None = None, window_seconds: int = 60, enforce_in_test: bool = False):
        super().__init__(app)
        self.max_requests = max_requests if max_requests is not None else settings.AUTH_RATE_LIMIT_PER_MINUTE
        self.window_seconds = window_seconds
        self.enforce_in_test = enforce_in_test
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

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
            now = time.monotonic()
            cutoff = now - self.window_seconds
            key = f"{self._client_ip(request)}:{request.url.path}"
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])))
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many authentication attempts. Please try again shortly."},
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

        return await call_next(request)
