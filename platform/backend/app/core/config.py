from functools import cached_property
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_PLACEHOLDER_SECRETS = {"", "change-me-session-secret"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "dev"
    firm_name: str = "Acme Advisory"
    # GST state code of the firm's registered place of business (33 = Tamil Nadu).
    # Used to decide CGST+SGST (intra-state) vs IGST (inter-state) on invoices.
    firm_state_code: str = "33"

    database_url: str = "sqlite+aiosqlite:///./dev.db"

    session_secret: str = "change-me-session-secret"
    session_ttl_minutes: int = 480
    session_cookie_secure: bool = False
    frontend_base_url: str = "http://localhost:3000"

    auth_type: str = "no_password"  # no_password | entra
    entra_tenant_id: str = ""
    entra_client_id: str = ""
    entra_client_secret: str = ""
    entra_redirect_uri: str = ""

    storage_backend: str = "local"  # local | s3
    storage_local_dir: str = "./storage"
    s3_bucket: str = ""
    s3_region: str = "ap-south-1"
    max_upload_mb: int = 25

    enable_scheduler: bool = True

    @model_validator(mode="after")
    def _refuse_unsafe_prod_config(self) -> "Settings":
        if self.app_env in {"staging", "prod"}:
            problems = []
            if self.session_secret in _PLACEHOLDER_SECRETS:
                problems.append("SESSION_SECRET is a placeholder")
            if self.auth_type == "no_password":
                problems.append("AUTH_TYPE=no_password is dev-only")
            if not self.session_cookie_secure:
                problems.append("SESSION_COOKIE_SECURE must be true")
            if self.database_url.startswith("sqlite"):
                problems.append("DATABASE_URL must point at Postgres")
            if problems:
                raise ValueError(f"Unsafe {self.app_env} configuration: " + "; ".join(problems))
        return self

    @cached_property
    def storage_path(self) -> Path:
        return Path(self.storage_local_dir).resolve()

    @property
    def is_dev(self) -> bool:
        return self.app_env in {"dev", "test"}


settings = Settings()
