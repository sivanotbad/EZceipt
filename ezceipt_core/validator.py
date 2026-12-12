from __future__ import annotations

import re
from ezceipt_core.models import ReceiptFlag, ReceiptRecord, SpendingPolicy

DEFAULT_POLICY = SpendingPolicy()


def _normalize_text(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip().lower())


def validate_receipts(
    receipts: list[ReceiptRecord], policy: SpendingPolicy
) -> list[ReceiptRecord]:
    """Run deterministic batch validation across all receipts."""
    seen_hashes: dict[str, str] = {}
    seen_signatures: dict[str, str] = {}

    keywords = [k.strip().lower() for k in policy.blocked_keywords if k.strip()]
    validated: list[ReceiptRecord] = []

    for receipt in receipts:
        flags: list[ReceiptFlag] = []

        # 1. Unreadable check
        if receipt.is_unreadable:
            flags.append(
                ReceiptFlag(
                    type="unreadable",
                    message="Receipt image is blurry, cropped, or damaged. Verify fields manually.",
                )
            )

        # 2. Missing required fields
        missing: list[str] = []
        if not receipt.merchant or not receipt.merchant.strip():
            missing.append("merchant")
        if not receipt.date or not receipt.date.strip():
            missing.append("date")
        if not receipt.currency or not receipt.currency.strip():
            missing.append("currency")
        if receipt.total is None:
            missing.append("total")

        if missing:
            flags.append(
                ReceiptFlag(
                    type="missing_fields",
                    message=f"Missing required field(s): {', '.join(missing)}.",
                )
            )

        # 3. Subtotal + Tax math check
        if (
            receipt.subtotal is not None
            and receipt.tax is not None
            and receipt.total is not None
        ):
            expected = receipt.subtotal + receipt.tax
            if abs(expected - receipt.total) > 0.05:
                flags.append(
                    ReceiptFlag(
                        type="math_mismatch",
                        message=(
                            f"Math mismatch: subtotal ({receipt.subtotal:.2f}) + "
                            f"tax ({receipt.tax:.2f}) = {expected:.2f}, "
                            f"but receipt total is {receipt.total:.2f}."
                        ),
                    )
                )

        # 4. Duplicate detection (SHA-256 hash OR merchant + date + total)
        is_duplicate = False
        if receipt.file_hash:
            existing_hash_id = seen_hashes.get(receipt.file_hash)
            if existing_hash_id:
                flags.append(
                    ReceiptFlag(
                        type="duplicate",
                        message=f"Duplicate file detected (identical SHA-256 hash to {existing_hash_id}).",
                    )
                )
                is_duplicate = True
            else:
                seen_hashes[receipt.file_hash] = receipt.id

        if (
            not is_duplicate
            and receipt.merchant
            and receipt.date
            and receipt.total is not None
        ):
            sig = f"{_normalize_text(receipt.merchant)}|{receipt.date.strip()}|{receipt.total:.2f}"
            existing_sig_id = seen_signatures.get(sig)
            if existing_sig_id:
                flags.append(
                    ReceiptFlag(
                        type="duplicate",
                        message=f"Possible duplicate expense (matches merchant, date, and total of {existing_sig_id}).",
                    )
                )
            else:
                seen_signatures[sig] = receipt.id

        # 5. Spending policy checks
        if receipt.category == "Meals":
            comparable = (
                receipt.converted_total
                if receipt.converted_total is not None
                else (
                    receipt.total
                    if receipt.currency
                    and receipt.currency.upper() == receipt.target_currency.upper()
                    else None
                )
            )
            if comparable is not None and comparable > policy.max_meal_amount:
                flags.append(
                    ReceiptFlag(
                        type="policy_violation",
                        message=(
                            f"Meal expense ({comparable:.2f} {receipt.target_currency}) "
                            f"exceeds the {policy.max_meal_amount:.2f} {receipt.target_currency} limit."
                        ),
                    )
                )

        if keywords:
            searchable = " ".join(
                [
                    receipt.merchant or "",
                    receipt.extraction_notes or "",
                    *[item.description for item in receipt.line_items],
                ]
            ).lower()
            matched = [kw for kw in keywords if kw in searchable]
            if matched:
                flags.append(
                    ReceiptFlag(
                        type="policy_violation",
                        message=f"Restricted keyword(s) detected: {', '.join(matched)}.",
                    )
                )

        validated.append(receipt.model_copy(update={"flags": flags}))

    return validated
