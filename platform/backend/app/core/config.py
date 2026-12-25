from functools import cached_property
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_PLACEHOLDER_SECRETS = {"", "change-me-session-secret"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "dev"
    firm_name: str = "BRR Consultancy"

    database_url: str = "sqlite+aiosqlite:///./dev.db"

    session_secret: str = "change-me-session-secret"
    session_ttl_minutes: int = 480
    session_cookie_secure: bool = False
    frontend_base_url: str = "http://localhost:3000"

    # Set-password and reset-password links stay valid this long.
    password_link_hours: int = 48

    # Email. With no SMTP host, emails are written to the log instead of sent.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    email_from: str = "no-reply@example.com"

    storage_backend: str = "local"  # local | s3
    storage_local_dir: str = "./storage"
    s3_bucket: str = ""
    s3_region: str = "ap-south-1"
    max_upload_mb: int = 25

    @model_validator(mode="after")
    def _refuse_unsafe_prod_config(self) -> "Settings":
        if self.app_env in {"staging", "prod"}:
            problems = []
            if self.session_secret in _PLACEHOLDER_SECRETS:
                problems.append("SESSION_SECRET is a placeholder")
            if not self.session_cookie_secure:
                problems.append("SESSION_COOKIE_SECURE must be true")
            if self.database_url.startswith("sqlite"):
                problems.append("DATABASE_URL must point at Postgres")
            if not self.smtp_host:
                problems.append("SMTP_HOST must be set so customers get their emails")
            if problems:
                raise ValueError(f"Unsafe {self.app_env} configuration: " + "; ".join(problems))
        return self

    @cached_property
    def storage_path(self) -> Path:
        return Path(self.storage_local_dir).resolve()

    @property
    def is_dev(self) -> bool:
        return self.app_env in {"dev", "test"}

    @property
    def email_is_logged(self) -> bool:
        """True when emails only go to the log (no SMTP). Links are then also shown on screen in dev."""
        return not self.smtp_host


settings = Settings()
