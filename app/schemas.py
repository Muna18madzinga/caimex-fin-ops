from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class UsageIn(BaseModel):
    occurred_at: datetime | None = None
    organization: str = Field(default="Nexus Enterprises", min_length=2, max_length=120)
    department: str = Field(min_length=2, max_length=100)
    project: str = Field(default="General", min_length=1, max_length=120)
    agent_name: str = Field(min_length=2, max_length=120)
    provider: str = Field(min_length=2, max_length=80)
    model: str = Field(min_length=1, max_length=120)
    input_tokens: int = Field(ge=0)
    cached_input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(ge=0)
    reasoning_tokens: int = Field(default=0, ge=0)
    requests: int = Field(default=1, ge=1)
    tasks_completed: int = Field(default=1, ge=0)
    latency_ms: float = Field(default=0, ge=0)
    quality_score: float | None = Field(default=None, ge=0, le=100)
    metadata_json: dict = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_cached_tokens(self):
        if self.cached_input_tokens > self.input_tokens:
            raise ValueError("cached_input_tokens cannot exceed input_tokens")
        return self


class UsageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    occurred_at: datetime
    department: str
    agent_name: str
    provider: str
    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float


class ProposalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    agent_name: str
    current_model: str
    recommended_model: str
    monthly_current_cost: float
    monthly_projected_cost: float
    expected_monthly_saving: float
    quality_floor: float
    recommended_quality: float
    rationale: str
    status: str


class ApprovalIn(BaseModel):
    approved_by: str = Field(min_length=2, max_length=120)
