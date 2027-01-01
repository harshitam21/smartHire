import os
from typing import List
from pydantic_settings import BaseSettings

_KNOWN_INSECURE_SECRETS = {
    "",
    "smarthire-ai-super-secret-jwt-key-production-replace-3829472",
    "supersecretjwtkey_change_for_production_env_smarthire_2026",
    "smarthire-production-secret-key-change-in-production-env",
    "change-me-in-production",
}


class Settings(BaseSettings):
    PROJECT_NAME: str = "SmartHire AI"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"

    # Secret Key for JWT
    SECRET_KEY: str = os.getenv("SECRET_KEY", "smarthire-ai-super-secret-jwt-key-production-replace-3829472")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database (PostgreSQL primary; override with DATABASE_URL in .env if needed)
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL",
        "postgresql://smarthire_user:smarthire_password@localhost:5432/smarthire_db",
    )

    # Redis (caching & distributed rate limiting)
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    REDIS_CACHE_TTL_SECONDS: int = int(os.getenv("REDIS_CACHE_TTL_SECONDS", "300"))

    # Uploads (Vercel Serverless Functions only allow writes under /tmp)
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "/tmp/uploads" if os.getenv("VERCEL") else "uploads")
    MAX_UPLOAD_SIZE_MB: int = 10

    # CORS (explicit origins only — no wildcard "*" with credentials)
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS_ORIGINS: str = os.getenv("CORS_ORIGINS", "")
    CORS_ORIGIN_REGEX: str = os.getenv(
        "CORS_ORIGIN_REGEX",
        r"^https://([a-z0-9-]+\.)*(amplifyapp\.com|amplify\.app|vercel\.app)$",
    )
    AUTH_RATE_LIMIT_PER_MINUTE: int = int(os.getenv("AUTH_RATE_LIMIT_PER_MINUTE", "20"))

    # Environment
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")

    # Gemini & Groq AI
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")

    # LiveKit
    LIVEKIT_URL: str = os.getenv("LIVEKIT_URL", "")
    LIVEKIT_API_KEY: str = os.getenv("LIVEKIT_API_KEY", "")
    LIVEKIT_API_SECRET: str = os.getenv("LIVEKIT_API_SECRET", "")

    # Google OAuth (Candidate Login & Sign Up)
    GOOGLE_CLIENT_ID: str = os.getenv("GOOGLE_CLIENT_ID", "")

    @property
    def allowed_cors_origins(self) -> List[str]:
        origins = [o for o in self.BACKEND_CORS_ORIGINS if o and o != "*"]
        if self.CORS_ORIGINS:
            for item in self.CORS_ORIGINS.split(","):
                cleaned = item.strip().rstrip("/")
                if cleaned and cleaned != "*" and cleaned not in origins:
                    origins.append(cleaned)
        return origins

    def validate_runtime_security(self) -> None:
        """Reject known placeholder JWT secrets when running in production."""
        if (self.ENVIRONMENT or "").lower() == "production":
            key = (self.SECRET_KEY or "").strip()
            if key in _KNOWN_INSECURE_SECRETS or len(key) < 32:
                raise RuntimeError(
                    "Insecure SECRET_KEY configured for production. "
                    "Set a unique random SECRET_KEY (>= 32 chars) in environment variables."
                )

    class Config:
        case_sensitive = True
        env_file = ".env"
        extra = "allow"


settings = Settings()
