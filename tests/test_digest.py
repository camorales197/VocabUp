"""Unit tests for daily GitHub Issue digest generation."""

from datetime import date
from pathlib import Path

from vocabup.digest import generate_digest_markdown, select_daily_batch


def test_select_daily_batch_paginates_and_wraps() -> None:
    items = [{"id": i} for i in range(5)]
    assert [x["id"] for x in select_daily_batch(items, 2, day_number=1)] == [0, 1]
    assert [x["id"] for x in select_daily_batch(items, 2, day_number=2)] == [2, 3]
    assert [x["id"] for x in select_daily_batch(items, 2, day_number=3)] == [4, 0]


def test_generate_digest_markdown_renders_cognates_and_false_friends() -> None:
    data_dir = Path("docs/data")
    if not (data_dir / "es-fr.json").exists():
        return

    md = generate_digest_markdown(
        sources=["es", "en", "it", "pt"],
        target="fr",
        data_dir=data_dir,
        num_cognates=10,
        num_false_friends=2,
        for_date=date(2026, 12, 20),
        day_number=1,
    )
    assert "Day 1 — 2026-12-20" in md
    assert "Today's 10 High-ROI Cognates" in md
    assert "Today's 2 False Friends" in md
    assert "<details>" in md
