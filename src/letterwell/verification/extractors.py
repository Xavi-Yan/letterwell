"""Scan once, giving links and addresses precedence over facts embedded in them."""

import re
from collections import defaultdict
from collections.abc import Hashable
from typing import cast

from letterwell.schemas import FactKind, Locale
from letterwell.verification.normalize import MONTHS, calendar_key, number_key, time_key

_MONTH = "(?:" + "|".join(MONTHS) + ")"
_DAY = r"\d{1,2}(?:st|nd|rd|th)?"
_YEAR = r"(?:,?\s+(?:de\s+)?\d{4})?"
_DATE = (
    rf"(?:\d{{4}}-\d{{2}}-\d{{2}}|\d{{1,2}}/\d{{1,2}}(?:/\d{{2}}(?:\d{{2}})?)?|"
    rf"(?:{_MONTH}\s+{_DAY}|{_DAY}\s+(?:de\s+)?{_MONTH}){_YEAR})"
)
_NUMBER = r"(?:[0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)(?:[.,][0-9]{1,2})?"
_CURRENCY = r"(?:[$€£]|USD|EUR|GBP)"
_SYMBOLS = {"$": "USD", "€": "EUR", "£": "GBP"}
_PATTERNS = {
    "url": r"""https?://[^\s<>"']+""",
    "email": r"[\w.+%-]{1,64}@[\w-]+(?:\.[\w-]+)+",
    "date": rf"{_DATE}\b",
    "time": r"(?:\d{1,2}:\d{2}(?:\s?[ap]m)?|\d{1,2}\s?[ap]m)\b",
    "amount": (
        rf"(?:[-−]?{_CURRENCY}\s*[-−]?{_NUMBER}(?!\d)|"
        rf"[-−]?{_NUMBER}\s*{_CURRENCY}(?!\w))"
    ),
    "percent": r"[-−]?[0-9]+(?:[.,][0-9]+)?\s*%",
    "phone": r"\+?(?:\(\d{2,4}\)|\d)(?:[ .()-]{0,3}\d){6,14}(?!\d)",
}
_TOKEN = re.compile(
    r"(?<!\w)(?:" + "|".join(f"(?P<{kind}>{pattern})" for kind, pattern in _PATTERNS.items()) + ")",
    re.IGNORECASE,
)


def _key(kind: FactKind, value: str, locale: Locale) -> Hashable | None:
    match kind:
        case "date":
            return calendar_key(value, locale)
        case "time":
            return time_key(value)
        case "amount":
            currency = re.sub(r"[\d\s.,−-]", "", value).upper()
            return _SYMBOLS.get(currency, currency), number_key(value)
        case "percent":
            return number_key(value)
        case "phone":
            return re.sub(r"\D", "", value)
        case "email":
            local, domain = value.rsplit("@", 1)
            return local, domain.lower()
        case "url":
            prefix = re.match(r"https?://[^/?#]+", value, re.IGNORECASE)
            if prefix:
                return prefix[0].lower() + value[prefix.end() :]
            return None


def extract(text: str, locale: Locale) -> dict[FactKind, dict[Hashable, str]]:
    facts: defaultdict[FactKind, dict[Hashable, str]] = defaultdict(dict)
    for token in _TOKEN.finditer(text):
        kind = cast(FactKind, token.lastgroup)
        value = token[0]
        if kind == "url":
            value = value.rstrip(".,;:!?")
            if value.endswith(")") and value.count(")") > value.count("("):
                value = value[:-1]
        key = _key(kind, value, locale)
        if key is not None:
            facts[kind].setdefault(key, value)
    return facts
