from app.models import ModelRate
from app.services.costing import calculate_cost

def test_cost_calculation_includes_cached_and_reasoning_tokens():
    rate = ModelRate(model="test", input_per_1m=1, cached_input_per_1m=0.1,
                     output_per_1m=2, reasoning_per_1m=3)
    cost = calculate_cost(rate, 1_000_000, 200_000, 100_000, 50_000)
    assert cost == 1.17
