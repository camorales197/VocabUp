"""Daily N-to-1 study digest generator for GitHub Issues."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

from vocabup.config import LANGUAGES

# Epoch date for deterministic Day 1, Day 2, ... numbering.
DIGEST_EPOCH = date(2026, 12, 19)
LIVE_APP_URL = "https://camorales197.github.io/VocabUp/"


def _lang_flag(code: str) -> str:
    info = LANGUAGES.get(code)
    return info.flag if info else "🌐"


def _lang_name(code: str) -> str:
    info = LANGUAGES.get(code)
    return info.name if info else code.upper()


def load_merged_for_digest(
    sources: list[str],
    target: str,
    data_dir: Path,
    min_sim: float = 0.70,
    hide_exact: bool = True,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Load and merge N -> 1 cognates and false friends from precomputed JSONs."""
    cognate_map: dict[str, dict[str, Any]] = {}
    datasets: list[tuple[str, dict[str, Any]]] = []

    for src in sources:
        path = data_dir / f"{src}-{target}.json"
        if not path.exists():
            raise FileNotFoundError(f"Missing dataset: {path}")
        data = json.loads(path.read_text(encoding="utf-8"))
        datasets.append((src, data))

        for c in data["cognates"]:
            bridge = {
                "lang": src,
                "src": c["src"],
                "form_sim": c["form_sim"],
                "sem_sim": c["sem_sim"],
                "exact": c["exact"],
            }
            existing = cognate_map.get(c["tgt"])
            if existing is None:
                cognate_map[c["tgt"]] = {
                    "tgt": c["tgt"],
                    "rank": c["rank"],
                    "zipf": c["zipf"],
                    "roi": c["roi"],
                    "best": bridge,
                    "bridges": [bridge],
                }
            else:
                existing["bridges"].append(bridge)
                if (bridge["form_sim"], bridge["sem_sim"]) > (
                    existing["best"]["form_sim"],
                    existing["best"]["sem_sim"],
                ):
                    existing["best"] = bridge
                    existing["roi"] = c["roi"]

    for entry in cognate_map.values():
        entry["bridges"].sort(key=lambda b: (b["form_sim"], b["sem_sim"]), reverse=True)

    cognates = [
        e
        for e in cognate_map.values()
        if e["best"]["form_sim"] >= min_sim and (not hide_exact or not e["best"]["exact"])
    ]
    cognates.sort(key=lambda e: (-e["roi"], e["rank"]))

    # Merge false friends with cross-language true-friend notes, deduplicated by target word.
    ff_by_tgt: dict[str, dict[str, Any]] = {}
    for src, data in datasets:
        for ff in data["false_friends"]:
            cog = cognate_map.get(ff["tgt"])
            true_bridges = (
                [b for b in cog["bridges"] if b["lang"] != src and b["form_sim"] >= 0.72]
                if cog
                else []
            )
            record = {
                **ff,
                "source_lang": src,
                "true_friend_bridges": true_bridges,
            }
            prev = ff_by_tgt.get(ff["tgt"])
            if prev is None or record["danger"] > prev["danger"]:
                ff_by_tgt[ff["tgt"]] = record

    false_friends = sorted(ff_by_tgt.values(), key=lambda f: (-f["danger"], f["rank"]))
    return cognates, false_friends


def select_daily_batch(
    items: list[dict[str, Any]],
    count: int,
    day_number: int,
) -> list[dict[str, Any]]:
    """Deterministically slice `count` items for `day_number` (1-indexed), wrapping cleanly."""
    if not items or count <= 0:
        return []
    n = len(items)
    start = ((day_number - 1) * count) % n
    return [items[(start + i) % n] for i in range(min(count, n))]


REPO_URL = "https://github.com/camorales197/VocabUp"
WORKFLOW_URL = f"{REPO_URL}/blob/main/.github/workflows/daily-digest.yml"
NEW_ISSUE_URL = f"{REPO_URL}/issues/new?title=Request+daily+digest:+%5Bsources%5D+%E2%86%92+%5Btarget%5D&body=Please+add+a+daily+digest+issue+for:%0A-+Known+languages:+%0A-+Target+language:+%0A"


def format_issue_body(sources: list[str], target: str) -> str:
    """Create the welcoming description body for a language-specific digest issue."""
    src_display = ", ".join(f"{_lang_flag(s)} **{_lang_name(s)}**" for s in sources)
    tgt_display = f"{_lang_flag(target)} **{_lang_name(target)}**"
    return (
        f"## Daily {tgt_display} Study Digest\n\n"
        f"Every day at **07:00 UTC**, this issue receives a bite-sized study comment with:\n"
        f"- **10 high-ROI cognates** unlocked from {src_display}\n"
        f"- **2 high-confidence false friends** (*faux amis*) to watch out for\n"
        f"- A collapsible **30-second self-test**\n\n"
        f"### 📬 How to Subscribe\n"
        f"Click **Subscribe** in the right-hand sidebar of this issue to get daily notifications (or emails, based on your GitHub notification settings).\n\n"
        f"### 🌍 Want a Different Language Setup?\n"
        f"VocabUp supports all 42 pairs across `ES`, `FR`, `EN`, `IT`, `PT`, `DE`, and `NL` (e.g., `ES + EN + FR → NL` or `EN → DE`). To get a dedicated daily issue for your language combination:\n"
        f"- **Quickest way:** [Open a request issue]({NEW_ISSUE_URL}) with the languages you know and the language you are learning.\n"
        f"- **Or open a PR:** Add a 6-line entry to the `matrix.digest` list in [`.github/workflows/daily-digest.yml`]({WORKFLOW_URL}) — the workflow will automatically create the issue and start posting daily!\n\n"
        f"🌐 Practice interactively with flashcards, pattern packs, and audio at **[VocabUp]({LIVE_APP_URL})**.\n"
    )


def generate_digest_markdown(
    sources: list[str],
    target: str,
    data_dir: Path = Path("docs/data"),
    num_cognates: int = 10,
    num_false_friends: int = 2,
    for_date: date | None = None,
    day_number: int | None = None,
    min_sim: float = 0.70,
    hide_exact: bool = True,
) -> str:
    """Render a daily Markdown study digest comment for a GitHub issue."""
    today = for_date or date.today()
    day_num = day_number if day_number is not None else max(1, (today - DIGEST_EPOCH).days + 1)

    cognates, false_friends = load_merged_for_digest(
        sources=sources,
        target=target,
        data_dir=data_dir,
        min_sim=min_sim,
        hide_exact=hide_exact,
    )
    daily_cogs = select_daily_batch(cognates, num_cognates, day_num)
    daily_ffs = select_daily_batch(false_friends, num_false_friends, day_num)

    src_badges = " + ".join(f"{_lang_flag(s)} {s.upper()}" for s in sources)
    tgt_badge = f"{_lang_flag(target)} {_lang_name(target)}"

    lines: list[str] = [
        f"### 📅 Day {day_num} — {today.isoformat()} ({src_badges} → {tgt_badge})",
        "",
        f"#### ✨ Today's {len(daily_cogs)} High-ROI Cognates",
        "",
        f"| Rank | {_lang_name(target)} Word | Known Language Bridge(s) | Similarity |",
        "| :---: | :--- | :--- | :---: |",
    ]

    for c in daily_cogs:
        bridges_str = " · ".join(
            f"{_lang_flag(b['lang'])} `{b['src']}`" for b in c["bridges"][:3]
        )
        sim_pct = f"{round(c['best']['form_sim'] * 100)}%"
        lines.append(f"| #{c['rank']} | **{c['tgt']}** | {bridges_str} | {sim_pct} |")

    lines.extend(
        [
            "",
            f"#### ⚠️ Today's {len(daily_ffs)} False Friends (Watch Out!)",
            "",
            f"| Rank | {_lang_name(target)} Word | Looks Like (Trap) | Actually Means | Note |",
            "| :---: | :--- | :--- | :--- | :--- |",
        ]
    )

    for ff in daily_ffs:
        trap = f"{_lang_flag(ff['source_lang'])} `{ff['lookalike_src']}`"
        meaning = ", ".join(ff["actual_src"])
        if ff["true_friend_bridges"]:
            b = ff["true_friend_bridges"][0]
            note = f"✅ True friend in {_lang_flag(b['lang'])} `{b['src']}`"
        else:
            note = "Different meaning"
        lines.append(f"| #{ff['rank']} | **{ff['tgt']}** | {trap} | {meaning} | {note} |")

    # Add a quick collapsible self-test using native GitHub Markdown <details>.
    quiz_words = ", ".join(f"**{c['tgt']}**" for c in daily_cogs[:5])
    lines.extend(
        [
            "",
            "<details>",
            "<summary>🧠 Quick 30-second self-test (click to reveal answers)</summary>",
            "",
            f"Can you recall the meaning of: {quiz_words}?",
            "",
        ]
    )
    for c in daily_cogs[:5]:
        b = c["best"]
        lines.append(f"- **{c['tgt']}** → {_lang_flag(b['lang'])} *{b['src']}*")
    lines.extend(
        [
            "</details>",
            "",
            f"<sub>Generated by [VocabUp]({LIVE_APP_URL}) · Subscribe to this issue for daily words.</sub>",
        ]
    )

    return "\n".join(lines)
