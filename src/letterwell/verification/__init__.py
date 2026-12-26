"""Compare distinct values without guessing which change replaced which fact."""

from typing import get_args

from letterwell.schemas import FactKind, FactWarning, Locale
from letterwell.verification.extractors import extract


def compare_facts(notes: str, context: str, draft: str, locale: Locale) -> list[FactWarning]:
    required = extract(notes, locale)
    reference = extract(context, locale)
    actual = extract(draft, locale)
    warnings = []
    for kind in get_args(FactKind):
        # Preserve the order and spelling of the first occurrence in each source.
        missing = [v for k, v in required[kind].items() if k not in actual[kind]]
        added = [
            v
            for k, v in actual[kind].items()
            if k not in required[kind] and k not in reference[kind]
        ]
        if missing or added:
            warnings.append(FactWarning(kind=kind, missing=missing, added=added))
    return warnings
