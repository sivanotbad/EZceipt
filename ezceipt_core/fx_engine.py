from __future__ import annotations

import re
from typing import Optional
import requests

_RATE_CACHE: dict[tuple[str, str, str], tuple[float, str]] = {}
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _fetch_frankfurter_rate(
    from_currency: str, to_currency: str, date: Optional[str]
) -> Optional[tuple[float, str]]:
    date_segment = (
        date.strip() if date and _ISO_DATE_RE.match(date.strip()) else "latest"
    )
    cache_key = (date_segment, from_currency, to_currency)
    if cache_key in _RATE_CACHE:
        return _RATE_CACHE[cache_key]

    def _try_fetch(segment: str) -> Optional[tuple[float, str]]:
        url = f"https://api.frankfurter.app/{segment}"
        resp = requests.get(
            url,
            params={"from": from_currency, "to": to_currency},
            timeout=8,
        )
        if not resp.ok:
            return None
        payload = resp.json()
        rate = payload.get("rates", {}).get(to_currency)
        if not isinstance(rate, (int, float)):
            return None
        return float(rate), str(payload.get("date") or segment)

    result = _try_fetch(date_segment)
    if result is None and date_segment != "latest":
        result = _try_fetch("latest")

    if result is not None:
        _RATE_CACHE[cache_key] = result
    return result


def convert_currency(
    amount: Optional[float],
    from_currency: Optional[str],
    to_currency: str,
    date: Optional[str],
) -> tuple[Optional[float], Optional[float], Optional[str]]:
    """
    Deterministic historical FX conversion via Frankfurter API.
    Returns (converted_total, exchange_rate, rate_date_used).
    """
    if amount is None or not from_currency:
        return None, None, None

    src = from_currency.strip().upper()
    dst = to_currency.strip().upper()
    if not re.match(r"^[A-Z]{3}$", src) or not re.match(r"^[A-Z]{3}$", dst):
        return None, None, None

    if src == dst:
        date_label = (
            date.strip() if date and _ISO_DATE_RE.match(date.strip()) else "same-currency"
        )
        return round(float(amount), 2), 1.0, date_label

    try:
        fx = _fetch_frankfurter_rate(src, dst, date)
        if fx is None:
            return None, None, None
        rate, rate_date = fx
        return round(float(amount) * rate, 2), rate, rate_date
    except requests.RequestException:
        return None, None, None
