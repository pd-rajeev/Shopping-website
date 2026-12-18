from pathlib import Path

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="SOUNDARYA_", env_file=".env", extra="ignore"
    )

    production: bool = False
    demo_catalog: bool = False
    mongo_uri: str = ""
    mongo_database: str = "soundarya"
    site_origin: str = "http://localhost:3000"
    secure_cookies: bool = False
    media_dir: Path = Path("media")
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_from: str = ""
    smtp_username: str = ""
    smtp_password: SecretStr = SecretStr("")

    @model_validator(mode="after")
    def validate_environment(self):
        self.site_origin = self.site_origin.rstrip("/")
        if self.production and (
            self.demo_catalog
            or not self.site_origin.startswith("https://")
            or not self.secure_cookies
        ):
            raise ValueError("Production requires HTTPS, secure cookies and live catalog data")
        if self.demo_catalog == bool(self.mongo_uri):
            raise ValueError("Configure exactly one catalog source: MongoDB or demo fixtures")
        return self
