from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CAIMEX AI FinOps"
    environment: str = "development"
    database_url: str = "sqlite:///./caimex.db"
    api_prefix: str = "/api/v1"
    currency: str = "USD"
    caimex_api_key: str | None = None
    caimex_base_url: str = "https://api.caimex.ai/v1"
    caimex_model: str = "caimex/auto"
    cors_origins_raw: str = "http://localhost:3000,http://localhost:5173"

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins_raw.split(",") if origin.strip()]

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
