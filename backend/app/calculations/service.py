"""Server-side Decimal financial calculation service mirroring VisaCert Studio decimal.js rules."""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

CENT = Decimal("0.01")
ICAI_UDIN_REGEX = re.compile(r"^[0-9]{8}[A-Z0-9]{10}$")
UDIN_MANDATORY_MESSAGE = "UDIN is mandatory for final certificate export."


def validate_icai_udin(raw_udin: str | None) -> str:
    """Validate mandatory ICAI 18-character UDIN syntax for final export without claiming ICAI portal verification."""
    normalized = (raw_udin or "").strip().upper()
    if not normalized:
        raise ValueError(UDIN_MANDATORY_MESSAGE)
    if not ICAI_UDIN_REGEX.fullmatch(normalized):
        raise ValueError(
            "UDIN must follow the 18-character ICAI format (2-digit year + 6-digit membership number + 10 alphanumeric characters)."
        )
    return normalized


def parse_positive_finite_decimal(raw_value: Any, field_name: str = "Exchange rate") -> Decimal:
    """Parse and validate a strictly positive finite Decimal value without float arithmetic."""
    if raw_value is None or (isinstance(raw_value, str) and not raw_value.strip()):
        raise ValueError(f"{field_name} must be a positive finite decimal.")
    try:
        dec = raw_value if isinstance(raw_value, Decimal) else Decimal(str(raw_value).strip())
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError(f"{field_name} must be a valid decimal number.") from exc
    if not dec.is_finite() or dec <= 0:
        raise ValueError(f"{field_name} must be a positive finite decimal.")
    return dec


def round_half_up_2dp(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(CENT, rounding=ROUND_HALF_UP)


def compute_effective_inr(amount_inr: Decimal | float | int, ownership_pct: Decimal | float | int | None = 100) -> Decimal:
    raw = Decimal(str(amount_inr or 0))
    pct = Decimal("100") if ownership_pct is None else Decimal(str(ownership_pct))
    if raw < 0:
        raise ValueError("Financial entry INR amount cannot be negative.")
    if pct <= 0 or pct > 100:
        raise ValueError("Ownership percentage must be greater than 0 and at most 100.")
    return round_half_up_2dp(raw * pct / Decimal("100"))


def convert_inr_to_fc(amount_inr: Decimal, exchange_rate_inr: Decimal) -> Decimal:
    if exchange_rate_inr <= 0:
        raise ValueError("Exchange rate INR per foreign currency unit must be strictly positive.")
    return round_half_up_2dp(amount_inr / exchange_rate_inr)


def aggregate_certificate_annexures(
    annexures_payload: dict[str, Any],
    exchange_rate_inr: Decimal | float | int | str,
    education_loan_availed: bool = False,
) -> dict[str, Any]:
    """Compute server-verified annexure totals, confirmed Net Worth (I+II+V), excluded income (III), and quarantined loan (IV)."""
    rate = parse_positive_finite_decimal(exchange_rate_inr, "Exchange rate")

    keys = (
        "immovableProperties",
        "bankBalances",
        "annualIncomes",
        "educationLoans",
        "familySavings",
    )

    annexure_results: dict[str, dict[str, Any]] = {}
    for key in keys:
        rows = annexures_payload.get(key) or []
        parsed_rows: list[dict[str, Any]] = []
        total_inr = Decimal("0.00")
        sum_rows_fc = Decimal("0.00")

        for idx, row in enumerate(rows):
            if not isinstance(row, dict):
                continue
            raw_amt = Decimal(str(row.get("amountINR") or 0))
            ownership = row.get("ownershipPercentage")
            eff_inr = compute_effective_inr(raw_amt, ownership if ownership is not None else 100)
            amt_fc = convert_inr_to_fc(eff_inr, rate)
            total_inr += eff_inr
            sum_rows_fc += amt_fc

            label = str(
                row.get("propertyType")
                or row.get("bankName")
                or row.get("earnedBy")
                or row.get("particulars")
                or row.get("category")
                or row.get("id")
                or f"Row {idx + 1}"
            )[:200]

            parsed_rows.append(
                {
                    "external_row_key": str(row.get("id") or f"{key}-{idx + 1}"),
                    "label": label,
                    "amount_inr": round_half_up_2dp(raw_amt),
                    "ownership_percentage": round_half_up_2dp(
                        100 if ownership is None else ownership
                    ),
                    "effective_inr": eff_inr,
                    "amount_fc": amt_fc,
                    "payload_json": row,
                }
            )

        annexure_results[key] = {
            "total_inr": total_inr,
            "total_fc": convert_inr_to_fc(total_inr, rate),
            "sum_rows_fc": sum_rows_fc,
            "row_count": len(parsed_rows),
            "rows": parsed_rows,
        }

    confirmed_inr = (
        annexure_results["immovableProperties"]["total_inr"]
        + annexure_results["bankBalances"]["total_inr"]
        + annexure_results["familySavings"]["total_inr"]
    )
    confirmed_fc = convert_inr_to_fc(confirmed_inr, rate)
    summed_fc = (
        annexure_results["immovableProperties"]["sum_rows_fc"]
        + annexure_results["bankBalances"]["sum_rows_fc"]
        + annexure_results["familySavings"]["sum_rows_fc"]
    )
    discrepancy_delta_fc = round_half_up_2dp(abs(confirmed_fc - summed_fc))
    has_rounding_discrepancy = discrepancy_delta_fc > Decimal("0.00")

    # R-INC-001: Annual income strictly excluded from Net Worth
    annual_income_inr = annexure_results["annualIncomes"]["total_inr"]
    annual_income_fc = annexure_results["annualIncomes"]["total_fc"]

    # R-LOAN-001: Education loan quarantined and excluded from Confirmed Assets
    loan_total_inr = annexure_results["educationLoans"]["total_inr"] if education_loan_availed else Decimal("0.00")
    loan_total_fc = annexure_results["educationLoans"]["total_fc"] if education_loan_availed else Decimal("0.00")

    return {
        "annexures": annexure_results,
        "total_assets_inr": confirmed_inr,
        "total_assets_fc": confirmed_fc,
        "displayed_rows_sum_fc": round_half_up_2dp(summed_fc),
        "converted_aggregate_fc": confirmed_fc,
        "has_rounding_discrepancy": has_rounding_discrepancy,
        "rounding_discrepancy_delta_fc": discrepancy_delta_fc,
        "annual_income_inr": annual_income_inr,
        "annual_income_fc": annual_income_fc,
        "loan_total_inr": loan_total_inr,
        "loan_total_fc": loan_total_fc,
    }
