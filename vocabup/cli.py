"""Typer CLI for building and inspecting VocabUp datasets."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional

import typer

from vocabup.config import PipelineConfig
from vocabup.pipeline import build_pair
from vocabup.similarity import EmbeddingStore

app = typer.Typer(
    name="vocabup",
    help="Language-agnostic N-to-1 cognate discovery and false-friend detection.",
    add_completion=False,
)


@app.command()
def build(
    src: str = typer.Option(..., "--src", "-s", help="Source language ISO code (e.g. es)"),
    tgt: str = typer.Option(..., "--tgt", "-t", help="Target language ISO code (e.g. fr)"),
    top_n: int = typer.Option(5000, "--top-n", "-n", help="Number of top target lemmas"),
    output_dir: Path = typer.Option(Path("docs/data"), "--output-dir", "-o"),
    cache_dir: Path = typer.Option(Path(".cache"), "--cache-dir"),
) -> None:
    """Build a single pairwise cognate & false-friend dataset."""
    cfg = PipelineConfig(top_n=top_n, output_dir=output_dir, cache_dir=cache_dir)
    typer.echo(f"Building {src} -> {tgt} (top {top_n} target lemmas)...")
    payload = build_pair(src, tgt, config=cfg)
    stats = payload["meta"]["stats"]
    typer.echo(
        f"Done {src} -> {tgt}: {stats['cognates_total']} cognates "
        f"({stats['cognates_sim_70']} with form_sim >= 0.70, {stats['cognates_exact']} exact), "
        f"{stats['false_friends_total']} false friends."
    )


@app.command("build-batch")
def build_batch(
    sources: str = typer.Option(
        "es,en,it,pt",
        "--sources",
        "-s",
        help="Comma-separated source language codes (e.g. es,en,it,pt)",
    ),
    tgt: str = typer.Option("fr", "--tgt", "-t", help="Target language ISO code"),
    top_n: int = typer.Option(5000, "--top-n", "-n", help="Number of top target lemmas"),
    output_dir: Path = typer.Option(Path("docs/data"), "--output-dir", "-o"),
    cache_dir: Path = typer.Option(Path(".cache"), "--cache-dir"),
) -> None:
    """Build multiple (src -> tgt) pairs sharing a single embedding store."""
    cfg = PipelineConfig(top_n=top_n, output_dir=output_dir, cache_dir=cache_dir)
    emb_store = EmbeddingStore(cfg.embedding_model, cfg.cache_dir)
    src_list = [s.strip().lower() for s in sources.split(",") if s.strip()]

    for src in src_list:
        if src == tgt.lower():
            continue
        typer.echo(f"Building {src} -> {tgt} (top {top_n})...")
        payload = build_pair(src, tgt, config=cfg, embeddings=emb_store)
        stats = payload["meta"]["stats"]
        typer.echo(
            f"  -> {stats['cognates_total']} cognates "
            f"({stats['cognates_sim_70']} >= 0.70), "
            f"{stats['false_friends_total']} false friends."
        )


@app.command("build-all")
def build_all(
    langs: str = typer.Option(
        "es,fr,en,it,pt,de,nl",
        "--langs",
        "-l",
        help="Comma-separated language codes to build all directed pairs for",
    ),
    top_n: int = typer.Option(5000, "--top-n", "-n", help="Number of top target lemmas"),
    skip_existing: bool = typer.Option(
        False, "--skip-existing", help="Skip pairs whose output JSON already exists"
    ),
    output_dir: Path = typer.Option(Path("docs/data"), "--output-dir", "-o"),
    cache_dir: Path = typer.Option(Path(".cache"), "--cache-dir"),
) -> None:
    """Build all N*(N-1) directed pairs for a set of languages."""
    cfg = PipelineConfig(top_n=top_n, output_dir=output_dir, cache_dir=cache_dir)
    emb_store = EmbeddingStore(cfg.embedding_model, cfg.cache_dir)
    lang_list = [s.strip().lower() for s in langs.split(",") if s.strip()]
    pairs = [(s, t) for t in lang_list for s in lang_list if s != t]

    typer.echo(f"Building {len(pairs)} directed pairs across {len(lang_list)} languages...")
    for idx, (src, tgt) in enumerate(pairs, start=1):
        out_path = output_dir / f"{src}-{tgt}.json"
        if skip_existing and out_path.exists():
            typer.echo(f"[{idx}/{len(pairs)}] Skipping existing {src} -> {tgt}")
            continue
        typer.echo(f"[{idx}/{len(pairs)}] Building {src} -> {tgt}...")
        payload = build_pair(src, tgt, config=cfg, embeddings=emb_store)
        stats = payload["meta"]["stats"]
        typer.echo(
            f"  -> {stats['cognates_total']} cognates "
            f"({stats['cognates_sim_70']} >= 0.70), "
            f"{stats['false_friends_total']} false friends."
        )


@app.command()
def inspect(
    sources: str = typer.Option("es,en", "--sources", "-s", help="Comma-separated source languages"),
    tgt: str = typer.Option("fr", "--tgt", "-t", help="Target language"),
    min_sim: float = typer.Option(0.70, "--min-sim", help="Form similarity threshold for coverage"),
    limit: int = typer.Option(15, "--limit", help="Number of sample cognates & false friends to print"),
    data_dir: Path = typer.Option(Path("docs/data"), "--data-dir", "-d"),
) -> None:
    """Inspect N-to-1 merged coverage, top cognates, and false friends in the terminal."""
    src_list = [s.strip().lower() for s in sources.split(",") if s.strip()]
    tgt = tgt.lower().strip()

    merged_cognates: dict[str, dict] = {}
    false_friends: list[dict] = []
    top_n = 0

    for src in src_list:
        path = data_dir / f"{src}-{tgt}.json"
        if not path.exists():
            typer.echo(f"Missing dataset: {path}", err=True)
            raise typer.Exit(code=1)
        data = json.loads(path.read_text(encoding="utf-8"))
        top_n = max(top_n, data["meta"]["top_n"])

        for c in data["cognates"]:
            tgt_w = c["tgt"]
            entry = merged_cognates.get(tgt_w)
            bridge = {"lang": src, "src": c["src"], "form_sim": c["form_sim"], "sem_sim": c["sem_sim"]}
            if entry is None:
                merged_cognates[tgt_w] = {
                    "tgt": tgt_w,
                    "rank": c["rank"],
                    "zipf": c["zipf"],
                    "best": bridge,
                    "roi": c["roi"],
                    "exact": c["exact"],
                    "bridges": [bridge],
                }
            else:
                entry["bridges"].append(bridge)
                if c["form_sim"] > entry["best"]["form_sim"]:
                    entry["best"] = bridge
                    entry["roi"] = c["roi"]
                    entry["exact"] = c["exact"]

        for ff in data["false_friends"]:
            false_friends.append({**ff, "source_lang": src})

    unlocked = [e for e in merged_cognates.values() if e["best"]["form_sim"] >= min_sim]
    unlocked.sort(key=lambda e: (-e["roi"], e["rank"]))
    false_friends.sort(key=lambda f: (-f["danger"], f["rank"]))

    pct = (100.0 * len(unlocked) / top_n) if top_n else 0.0
    typer.echo(f"\n=== {' + '.join(s.upper() for s in src_list)} -> {tgt.upper()} ===")
    typer.echo(
        f"Coverage (form_sim >= {min_sim:.2f}): {len(unlocked)} / {top_n} target lemmas ({pct:.1f}%)"
    )

    # Show per-source primary unlock counts
    primary_counts = {s: 0 for s in src_list}
    for e in unlocked:
        primary_counts[e["best"]["lang"]] += 1
    breakdown = ", ".join(f"{s.upper()}: {primary_counts[s]}" for s in src_list)
    typer.echo(f"Best-bridge breakdown: {breakdown}")

    typer.echo(f"\nTop {limit} Cognates (by ROI):")
    for e in unlocked[:limit]:
        b = e["best"]
        typer.echo(
            f"  #{e['rank']:<4} {e['tgt']:<16} <- [{b['lang'].upper()}] {b['src']:<16} "
            f"form={b['form_sim']:.2f}  sem={b['sem_sim']:.2f}  zipf={e['zipf']:.2f}  roi={e['roi']:.2f}"
        )

    typer.echo(f"\nTop {limit} False Friends (by danger score):")
    for f in false_friends[:limit]:
        actual = ", ".join(f["actual_src"])
        typer.echo(
            f"  #{f['rank']:<4} {f['tgt']:<16} != [{f['source_lang'].upper()}] {f['lookalike_src']:<16} "
            f"(actually: {actual})  form={f['form_sim']:.2f}  sem={f['sem_sim']:.2f}"
        )


if __name__ == "__main__":
    app()
