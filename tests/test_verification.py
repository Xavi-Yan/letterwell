import pytest

from letterwell.verification import compare_facts


@pytest.mark.parametrize(
    ("kind", "notes", "draft"),
    [
        ("amount", "-$25", "$25"),
        ("amount", "€-50", "€50"),
        ("percent", "-10%", "10%"),
        ("percent", "12.345%", "12345%"),
        ("url", "https://example.org/wiki/Topic_(1)", "https://example.org/wiki/Topic_(1"),
        ("date", "03/15/27", "03/15/28"),
    ],
)
def test_preserves_meaningful_differences(kind, notes, draft):
    warnings = compare_facts(notes, "", draft, "en-US")
    assert len(warnings) == 1
    assert warnings[0].kind == kind
    assert warnings[0].missing == [notes]
    assert warnings[0].added == [draft]


def test_spanish_dates_reordered_values_and_duplicates_are_equivalent():
    assert (
        compare_facts(
            "15/03/2027 15:00. 1.000 € y 300 €. 300 €.",
            "",
            "300 EUR y €1000.00. 15 de marzo de 2027, 3 pm.",
            "es-ES",
        )
        == []
    )


def test_does_not_extract_dates_or_amounts_from_links_or_email_addresses():
    warnings = compare_facts(
        "https://example.org/2027-03-15?pay=$50 and 5551212@example.org.", "", "", "en-US"
    )
    assert [w.kind for w in warnings] == ["email", "url"]


def test_reports_unique_facts_in_order_without_guessing_pairs():
    (warning,) = compare_facts("$55 $45 $55 $60", "I offered $25", "$60 $20 $25 $10 $20", "en-US")
    assert warning.missing == ["$55", "$45"]
    assert warning.added == ["$20", "$10"]


def test_unrecognized_month_spelling_never_interferes_with_generation():
    assert compare_facts("Aprıl 12", "", "Meet soon.", "en-US") == []


@pytest.mark.parametrize(
    ("kind", "original", "equivalent", "different"),
    [
        ("date", "March 15, 2027", "2027-03-15", "March 18, 2027"),
        ("date", "15 de marzo", "March 15th", "16 de marzo"),
        ("date", "03/15/2027", "15 March 2027", "03/15/2028"),
        ("time", "3 PM", "15:00", "3:30 pm"),
        ("amount", "$2,500", "USD 2500.00", "$2,600"),
        ("amount", "2.500,00 €", "€2500", "2.500,50 €"),
        ("amount", "£500", "500 GBP", "$500"),
        ("percent", "12.5%", "12,50 %", "15%"),
        ("email", "Ada@Example.COM", "Ada@example.com", "Sam@example.com"),
        ("url", "https://EXAMPLE.org/a?b=2", "https://example.org/a?b=2", "https://example.org/A"),
        ("phone", "+1 (415) 555-0101", "+1 415 555 0101", "+1 415 555 0102"),
    ],
)
def test_only_reports_distinct_missing_and_added_values(kind, original, equivalent, different):
    warnings = compare_facts(
        f"Confirm {original} and {original}.",
        "",
        f"Confirm {equivalent}. Also {different}.",
        "en-US",
    )
    assert [w.model_dump() for w in warnings] == [
        {"kind": kind, "missing": [], "added": [different]}
    ]
