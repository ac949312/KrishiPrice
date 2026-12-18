"""
What-If Router — interactive sensitivity analysis and saved scenarios.
"""

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Scenario, User
from app.auth import get_current_user
from app.schemas import (
    WhatIfRequest,
    WhatIfResponse,
    WhatIfResult,
    SavedScenarioCreate,
    SavedScenarioResponse,
)

router = APIRouter()


def _calc(costs, production, price) -> WhatIfResult:
    total_cost = (
        costs.seed + costs.fertilizer + costs.pesticide + costs.labour
        + costs.irrigation + costs.machinery + costs.transportation
        + costs.miscellaneous
    )
    revenue = price * production
    profit = revenue - total_cost
    roi = (profit / total_cost * 100) if total_cost > 0 else 0.0
    return WhatIfResult(
        label="",
        total_cost=round(total_cost, 2),
        revenue=round(revenue, 2),
        profit=round(profit, 2),
        roi=round(roi, 2),
    )


def _run_what_if(payload: WhatIfRequest) -> WhatIfResponse:
    base_result = _calc(payload.base_costs, payload.base_production, payload.base_price)
    base_result.label = "Base Case"

    scenario_results = []
    for scenario in payload.scenarios:
        costs = payload.base_costs.model_copy()
        if scenario.fertilizer is not None:
            costs.fertilizer = scenario.fertilizer
        if scenario.labour is not None:
            costs.labour = scenario.labour
        if scenario.transportation is not None:
            costs.transportation = scenario.transportation

        production = scenario.expected_production if scenario.expected_production is not None else payload.base_production
        result = _calc(costs, production, scenario.selling_price)
        result.label = scenario.label
        scenario_results.append(result)

    return WhatIfResponse(base=base_result, scenarios=scenario_results)


@router.post("/", response_model=WhatIfResponse)
def what_if_analysis(payload: WhatIfRequest):
    return _run_what_if(payload)


@router.get("/scenarios", response_model=List[SavedScenarioResponse])
def list_saved_scenarios(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.query(Scenario).filter(Scenario.user_id == current_user.id).order_by(Scenario.created_at.desc()).all()
    return [
        SavedScenarioResponse(
            id=r.id,
            name=r.name or f"Scenario #{r.id}",
            config=WhatIfRequest(**r.config_json),
            result=WhatIfResponse(**r.result_json),
            created_at=r.created_at,
        )
        for r in rows
        if r.config_json and r.result_json
    ]


@router.post("/scenarios", response_model=SavedScenarioResponse, status_code=201)
def save_scenario(
    payload: SavedScenarioCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    computed = _run_what_if(payload.config)
    row = Scenario(
        user_id=current_user.id,
        name=payload.name.strip(),
        config_json=payload.config.model_dump(),
        result_json=computed.model_dump(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    return SavedScenarioResponse(
        id=row.id,
        name=row.name,
        config=payload.config,
        result=computed,
        created_at=row.created_at,
    )


@router.delete("/scenarios/{scenario_id}", status_code=204)
def delete_scenario(
    scenario_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = db.query(Scenario).filter(Scenario.id == scenario_id, Scenario.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Saved scenario not found")
    db.delete(row)
    db.commit()
