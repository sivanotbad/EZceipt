from __future__ import annotations

import json
from google import genai
from google.genai import types

from ezceipt_core.models import ReceiptExtraction, ReceiptRecord

EXTRACTION_PROMPT = """You are EZceipt's strict receipt extraction engine.
Extract structured expense data from the attached multilingual receipt image or PDF.

CRITICAL RULES:
1. NEVER invent, guess, or hallucinate numbers or text. If a field is blurry, cropped, cut off, or missing, return null for that field and set its confidence to "low".
2. If the receipt as a whole is blurry, low-contrast, cropped, or damaged so key totals/dates cannot be read reliably, set is_unreadable to true.
3. Normalize dates to YYYY-MM-DD (e.g., 18/11/2026 or 2026年11月20日 -> 2026-11-20). If the date is illegible or missing, return null.
4. Normalize currency to a 3-letter ISO code (e.g., € -> EUR, ¥ -> JPY, $ -> USD when US/unspecified, £ -> GBP). If uncertain, set confidence to "medium" or "low", or null if completely unknown.
5. Extract subtotal, tax, and total exactly as printed on the receipt. Do NOT "fix" math errors on the receipt—report the exact printed numbers so our deterministic validator can catch math mismatches.
6. For line_items, extract each item's description and numeric amount. If an item is in a non-English language, include the original name and English translation in parentheses when helpful (e.g., "Vin Rouge (Red Wine)").
7. Set confidence ("high", "medium", or "low") honestly for each field.
"""


MODEL_CANDIDATES = ("gemini-2.5-flash", "gemini-3.5-flash-lite")


def _generate_with_fallback(
    client: genai.Client,
    contents: object,
    config: types.GenerateContentConfig,
):
    last_exc: Exception | None = None
    for model_name in MODEL_CANDIDATES:
        try:
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            last_exc = exc
            msg = str(exc)
            if "404" in msg or "NOT_FOUND" in msg or "no longer available" in msg:
                continue
            raise
    if last_exc is not None:
        raise last_exc
    raise RuntimeError("No Gemini model candidates available.")


def parse_receipt(
    file_bytes: bytes, mime_type: str, api_key: str
) -> ReceiptExtraction:
    """Extract structured receipt data using Gemini Structured Outputs."""
    client = genai.Client(api_key=api_key)
    response = _generate_with_fallback(
        client,
        contents=[
            types.Part.from_bytes(data=file_bytes, mime_type=mime_type),
            EXTRACTION_PROMPT,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=ReceiptExtraction,
            temperature=0.0,
        ),
    )

    if not response.text:
        raise ValueError("Gemini returned an empty response.")

    return ReceiptExtraction.model_validate_json(response.text)


def answer_spending_question(
    question: str,
    receipts: list[ReceiptRecord],
    target_currency: str,
    api_key: str,
) -> str:
    """Answer spending questions grounded strictly in the provided receipt batch."""
    if not receipts:
        return (
            "No receipts are currently loaded. Upload receipts or click "
            '"Load Sample Receipts" to ask questions about your spending.'
        )

    compact = [
        {
            "id": r.id,
            "file_name": r.file_name,
            "merchant": r.merchant,
            "date": r.date,
            "category": r.category,
            "original_currency": r.currency,
            "subtotal": r.subtotal,
            "tax": r.tax,
            "original_total": r.total,
            "converted_total": r.converted_total,
            "exchange_rate": r.exchange_rate,
            "target_currency": r.target_currency,
            "line_items": [item.model_dump() for item in r.line_items],
            "is_unreadable": r.is_unreadable,
            "flags": [f.model_dump() for f in r.flags],
            "extraction_notes": r.extraction_notes,
        }
        for r in receipts
    ]

    system_instruction = (
        "You are EZceipt's grounded Spending Q&A assistant.\n"
        "Answer the user's question using ONLY the provided receipt JSON data.\n"
        "Rules:\n"
        "1. Cite exact receipt IDs inline in square brackets like [R1] or [R2] whenever you reference a receipt, merchant, amount, or flag.\n"
        "2. Never invent numbers, dates, merchants, or receipts that are not in the data.\n"
        f"3. Use converted_total (in {target_currency}) when summing or comparing amounts across currencies, and note if any receipt has a null converted_total or active flags.\n"
        "4. Keep your answer concise, accurate, and clearly formatted."
    )

    client = genai.Client(api_key=api_key)
    response = _generate_with_fallback(
        client,
        contents=(
            f"Target Currency: {target_currency}\n\n"
            f"Receipts JSON:\n{json.dumps(compact, indent=2)}\n\n"
            f"User Question: {question}"
        ),
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=0.1,
        ),
    )

    return (response.text or "No response generated.").strip()
