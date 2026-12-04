"""Server-side Financial Calculation Verification Endpoint."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth.jwt_verifier import AuthenticatedSupabaseUser, get_current_user
from app.calculations.service import aggregate_certificate_annexures

router = APIRouter(prefix="/api/calculations", tags=["calculations"])

INDICATIVE_REFERENCE_RATES: dict[str, str] = {
    "USD": "84.50",
    "GBP": "108.20",
    "EUR": "91.80",
    "CAD": "61.75",
    "AUD": "54.80",
    "NZD": "50.40",
    "SGD": "63.10",
    "INR": "1.00",
}


class EvaluateCalculationsRequest(BaseModel):
    exchangeRateINR: float | str = Field(...)
    educationLoanAvailed: bool = False
    annexures: dict[str, Any] = Field(default_factory=dict)


@router.get("/reference-rate/{currency_code}")
def get_reference_rate(
    currency_code: str,
    _user: AuthenticatedSupabaseUser = Depends(get_current_user),
) -> dict[str, Any]:
    code = currency_code.strip().upper()
    indicative = INDICATIVE_REFERENCE_RATES.get(code)
    return {
        "currencyCode": code,
        "liveAvailable": False,
        "indicativeAvailable": indicative is not None,
        "referenceRateINR": indicative,
        "source": "Indicative Reference Catalog (Non-Overwriting)" if indicative else None,
        "note": "Reference rates never overwrite manually entered CA exchange rates.",
    }


@router.post("/evaluate")
def evaluate_financials(
    body: EvaluateCalculationsRequest,
    _user: AuthenticatedSupabaseUser = Depends(get_current_user),
) -> dict[str, Any]:
    try:
        res = aggregate_certificate_annexures(
            annexures_payload=body.annexures,
            exchange_rate_inr=body.exchangeRateINR,
            education_loan_availed=body.educationLoanAvailed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return {
        "totalAssetsINR": float(res["total_assets_inr"]),
        "totalAssetsFC": float(res["total_assets_fc"]),
        "displayedRowsSumFC": float(res["displayed_rows_sum_fc"]),
        "convertedAggregateFC": float(res["converted_aggregate_fc"]),
        "hasRoundingDiscrepancy": res["has_rounding_discrepancy"],
        "roundingDiscrepancyDeltaFC": float(res["rounding_discrepancy_delta_fc"]),
        "annualIncomeINR": float(res["annual_income_inr"]),
        "annualIncomeFC": float(res["annual_income_fc"]),
        "loanTotalINR": float(res["loan_total_inr"]),
        "loanTotalFC": float(res["loan_total_fc"]),
    }
