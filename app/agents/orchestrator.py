from sqlalchemy.orm import Session

from app.agents.cost_insight import investigate_costs
from app.agents.optimisation import generate_proposals
from app.services.analytics import forecast_monthly, summary


def run_cost_investigation(db: Session, quality_floor: float = 95.0) -> dict:
    overview = summary(db)
    findings = investigate_costs(db)
    forecast = forecast_monthly(db)
    proposals = generate_proposals(db, quality_floor)
    return {
        "status": "completed",
        "steps": ["usage_summary", "cost_driver_investigation", "monthly_forecast", "model_optimisation"],
        "overview": overview,
        "investigation": findings,
        "forecast": forecast,
        "proposals_created": len(proposals),
        "proposals": [
            {
                "id": p.id,
                "agent": p.agent_name,
                "from_model": p.current_model,
                "to_model": p.recommended_model,
                "expected_monthly_saving_usd": p.expected_monthly_saving,
                "quality_floor": p.quality_floor,
                "quality_score": p.recommended_quality,
            }
            for p in proposals
        ],
        "governance": "No production routing is changed. Proposals require human approval.",
    }
