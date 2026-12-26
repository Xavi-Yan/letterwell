"""Comparison keys for common English and Spanish formats."""

import re
from datetime import date
from decimal import Decimal

from letterwell.schemas import Locale

MONTHS = {
    name: index
    for index, pair in enumerate(
        (
            ("january", "enero"),
            ("february", "febrero"),
            ("march", "marzo"),
            ("april", "abril"),
            ("may", "mayo"),
            ("june", "junio"),
            ("july", "julio"),
            ("august", "agosto"),
            ("september", "septiembre"),
            ("october", "octubre"),
            ("november", "noviembre"),
            ("december", "diciembre"),
        ),
        start=1,
    )
    for name in pair
}


def calendar_key(value: str, locale: Locale) -> tuple[int | None, int, int] | None:
    numbers = [int(n) for n in re.findall(r"\d+", value)]
    month_name = next((word for word in value.lower().split() if word in MONTHS), None)
    if month_name:
        month = MONTHS[month_name]
        day = numbers[0]
        year = numbers[1] if len(numbers) > 1 else None
    elif "-" in value:
        year, month, day = numbers
    elif "/" in value:
        first, second = numbers[:2]
        month, day = (first, second) if locale == "en-US" else (second, first)
        year = numbers[2] if len(numbers) > 2 else None
        if year is not None and len(value.rsplit("/", 1)[1]) == 2:
            year += 2000
    else:
        return None
    try:
        date(2000 if year is None else year, month, day)  # Allow leap day without a year.
    except ValueError:
        return None
    return year, month, day


def time_key(value: str) -> tuple[int, int] | None:
    parts = re.findall(r"\d+", value)
    hour, minute = int(parts[0]), int(parts[1]) if len(parts) > 1 else 0
    if value.lower().endswith("m"):
        if not 1 <= hour <= 12:
            return None
        hour = hour % 12 + (12 if value.lower().endswith("pm") else 0)
    if hour < 24 and minute < 60:
        return hour, minute
    return None


def number_key(value: str) -> Decimal:
    sign = "-" if "-" in value or "−" in value else ""
    digits = re.sub(r"[^0-9.,]", "", value)
    if value.endswith("%"):
        return Decimal(sign + digits.replace(",", "."))
    # Monetary amounts accept one or two decimals. A three-digit group is thousands.
    if re.search(r"[.,]\d{1,2}$", digits):
        whole, fraction = re.split(r"[.,](?=\d{1,2}$)", digits)
        return Decimal(sign + re.sub(r"[.,]", "", whole) + "." + fraction)
    return Decimal(sign + re.sub(r"[.,]", "", digits))
