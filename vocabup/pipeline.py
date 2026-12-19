"""Core offline NLP pipeline for pairwise cognate & false-friend generation."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from rapidfuzz import process as rf_process
from rapidfuzz.distance import Levenshtein

from vocabup.config import LANGUAGES, PipelineConfig
from vocabup.lexicon import BilingualLexicon, load_bilingual_lexicon
from vocabup.similarity import (
    EmbeddingStore,
    compute_form_similarity,
    compute_roi_score,
    is_exact_match,
    normalize_latin,
)
from vocabup.vocab import VocabEntry, extract_top_lemmas


from wordfreq import zipf_frequency


def find_cognates(
    target_vocab: list[VocabEntry],
    lexicon: BilingualLexicon,
    embeddings: EmbeddingStore,
    config: PipelineConfig,
    source_zipf_lookup: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    """Identify and rank true cognates for each target lemma."""
    cognates: list[dict[str, Any]] = []

    def _src_zipf(w: str) -> float:
        if source_zipf_lookup is not None and w in source_zipf_lookup:
            return source_zipf_lookup[w]
        return zipf_frequency(w, lexicon.src)

    for entry in target_vocab:
        tgt_word = entry.lemma
        candidates = lexicon.tgt_to_src.get(tgt_word)
        if not candidates:
            continue

        scored: list[tuple[float, float, bool, str]] = []
        for src_word in candidates:
            exact = is_exact_match(src_word, tgt_word)
            sz = _src_zipf(src_word)
            min_z = config.min_exact_src_zipf if exact else config.min_src_zipf
            if sz < min_z:
                continue

            sem_sim = embeddings.cosine_similarity(lexicon.src, src_word, lexicon.tgt, tgt_word)
            if sem_sim < config.min_cognate_sem_sim:
                continue
            form_sim = compute_form_similarity(src_word, tgt_word)
            mutual = lexicon.is_mutual(src_word, tgt_word)
            scored.append((form_sim, sem_sim, mutual, src_word))

        if not scored:
            continue

        # Best cognate bridge maximizes form_sim, breaking ties with mutual & sem_sim.
        scored.sort(key=lambda item: (item[0], item[2], item[1]), reverse=True)
        best_form_sim, best_sem_sim, best_mutual, best_src = scored[0]

        if best_form_sim < config.min_cognate_form_sim:
            continue

        alt_srcs = [s for (_, _, _, s) in scored[1:3]]
        roi = compute_roi_score(
            zipf=entry.zipf,
            form_sim=best_form_sim,
            freq_weight=config.roi_freq_weight,
            sim_weight=config.roi_sim_weight,
        )

        cognates.append(
            {
                "tgt": tgt_word,
                "src": best_src,
                "rank": entry.rank,
                "zipf": entry.zipf,
                "form_sim": best_form_sim,
                "sem_sim": best_sem_sim,
                "roi": roi,
                "exact": is_exact_match(best_src, tgt_word),
                "mutual": best_mutual,
                "alt_srcs": alt_srcs,
            }
        )

    cognates.sort(key=lambda r: (-r["roi"], r["rank"]))
    return cognates


def find_false_friends(
    target_vocab: list[VocabEntry],
    source_vocab: list[VocabEntry],
    lexicon: BilingualLexicon,
    embeddings: EmbeddingStore,
    config: PipelineConfig,
    cognate_map: dict[str, float] | None = None,
) -> list[dict[str, Any]]:
    """Detect high-precision false friends (lookalikes with divergent meanings)."""
    # Exclude target words that already have a strong true cognate in source_lang
    # (e.g., FR "élection" -> EN "election" should never be flagged against "electron").
    best_true_sim = cognate_map or {}

    tgt_filtered = [
        e
        for e in target_vocab
        if e.zipf >= config.min_false_friend_zipf
        and len(e.lemma) >= 4
        and best_true_sim.get(e.lemma, 0.0) < config.max_true_cognate_sim_for_ff
    ]
    src_filtered = [
        e
        for e in source_vocab
        if e.zipf >= config.min_false_friend_zipf and len(e.lemma) >= 4
    ]

    if not tgt_filtered or not src_filtered:
        return []

    tgt_norms = [normalize_latin(e.lemma) for e in tgt_filtered]
    src_norms = [normalize_latin(e.lemma) for e in src_filtered]

    # Fast matrix of accent-stripped Levenshtein similarities to pre-filter candidates.
    sim_matrix = rf_process.cdist(
        tgt_norms,
        src_norms,
        scorer=Levenshtein.normalized_similarity,
        workers=-1,
    )

    tgt_indices, src_indices = np.where(sim_matrix >= 0.62)

    best_per_tgt: dict[str, dict[str, Any]] = {}

    for t_idx, s_idx in zip(tgt_indices.tolist(), src_indices.tolist()):
        t_entry = tgt_filtered[t_idx]
        s_entry = src_filtered[s_idx]
        tgt_word = t_entry.lemma
        src_word = s_entry.lemma

        # False friends share an etymological onset; skip coincidental rhymes
        # with different starting letters (e.g., hiver/liver, bruit/fruit, payer/layer).
        if tgt_norms[t_idx][0] != src_norms[s_idx][0]:
            continue

        # Must NOT be a known translation in MUSE.
        if lexicon.is_translation(src_word, tgt_word):
            continue

        actual_translations = sorted(
            w
            for w in lexicon.tgt_to_src.get(tgt_word, ())
            if zipf_frequency(w, lexicon.src) >= config.min_src_zipf
        )
        if not actual_translations:
            continue

        form_sim = compute_form_similarity(src_word, tgt_word)

        # For short 4-letter words, require an exact lookalike (e.g., pain/pain, coin/coin, sale/sale)
        # to avoid flagging coincidental 1-letter rhymes (lire/tire, mort/port).
        if min(len(tgt_norms[t_idx]), len(src_norms[s_idx])) <= 4:
            if form_sim < 1.0:
                continue
        elif form_sim < config.min_false_friend_form_sim:
            continue

        # Lookalike must be substantially closer in form than any true translation.
        if form_sim <= best_true_sim.get(tgt_word, 0.0) + 0.10:
            continue

        sem_sim = embeddings.cosine_similarity(lexicon.src, src_word, lexicon.tgt, tgt_word)
        if sem_sim > config.max_false_friend_sem_sim:
            continue

        # Ensure the lookalike isn't semantically close to one of the real translations.
        max_trans_sim = max(
            (
                embeddings.cosine_similarity(lexicon.src, src_word, lexicon.src, real_src)
                for real_src in actual_translations
            ),
            default=0.0,
        )
        if max_trans_sim >= 0.60:
            continue

        ranked_actual = sorted(
            actual_translations,
            key=lambda w: (
                lexicon.is_mutual(w, tgt_word),
                embeddings.cosine_similarity(lexicon.src, w, lexicon.tgt, tgt_word),
            ),
            reverse=True,
        )[:3]

        # Also find what the source lookalike actually means in the target language
        # so the Quiz and False Friends views can show both sides' real meanings.
        lookalike_tgt_candidates = sorted(
            w
            for w in lexicon.src_to_tgt.get(src_word, ())
            if zipf_frequency(w, lexicon.tgt) >= config.min_src_zipf
        )
        ranked_lookalike_tgt = sorted(
            lookalike_tgt_candidates,
            key=lambda w: (
                lexicon.is_mutual(src_word, w),
                embeddings.cosine_similarity(lexicon.src, src_word, lexicon.tgt, w),
            ),
            reverse=True,
        )[:3]

        danger = round(
            compute_roi_score(t_entry.zipf, form_sim, freq_weight=0.45, sim_weight=0.55)
            * (1.0 - max(0.0, sem_sim)),
            4,
        )

        record = {
            "tgt": tgt_word,
            "lookalike_src": src_word,
            "actual_src": ranked_actual,
            "lookalike_tgt": ranked_lookalike_tgt,
            "rank": t_entry.rank,
            "zipf": t_entry.zipf,
            "src_zipf": s_entry.zipf,
            "form_sim": form_sim,
            "sem_sim": sem_sim,
            "danger": danger,
        }

        prev = best_per_tgt.get(tgt_word)
        if prev is None or danger > prev["danger"]:
            best_per_tgt[tgt_word] = record

    false_friends = sorted(best_per_tgt.values(), key=lambda r: (-r["danger"], r["rank"]))
    return false_friends[: config.max_false_friends]


def build_pair(
    src: str,
    tgt: str,
    config: PipelineConfig | None = None,
    embeddings: EmbeddingStore | None = None,
) -> dict[str, Any]:
    """Run the full offline NLP pipeline for a single (src -> tgt) language pair."""
    cfg = config or PipelineConfig()
    src = src.lower().strip()
    tgt = tgt.lower().strip()
    if src == tgt:
        raise ValueError("Source and target languages must be different.")

    # 1. Load bidirectional MUSE lexicon.
    lexicon = load_bilingual_lexicon(src, tgt, cfg.cache_dir, min_word_len=cfg.min_word_len)

    # 2. Extract top-N frequent content lemmas for target (restricted to MUSE-known words
    # to eliminate proper nouns, web typos, and untranslatable noise).
    target_vocab = extract_top_lemmas(
        lang=tgt,
        top_n=cfg.top_n,
        min_word_len=cfg.min_word_len,
        allowed_vocab=set(lexicon.tgt_to_src.keys()),
    )

    # Extract source vocabulary pool for false-friend detection.
    source_vocab = extract_top_lemmas(
        lang=src,
        top_n=cfg.source_pool_size,
        min_word_len=cfg.min_word_len,
        allowed_vocab=set(lexicon.src_to_tgt.keys()),
    )

    # 3. Compute & cache multilingual embeddings for all needed words.
    emb_store = embeddings or EmbeddingStore(cfg.embedding_model, cfg.cache_dir)
    tgt_words = {e.lemma for e in target_vocab}
    src_words = {e.lemma for e in source_vocab}
    for t_w in tgt_words:
        src_words.update(lexicon.tgt_to_src.get(t_w, ()))

    emb_store.ensure_words(tgt, tgt_words)
    emb_store.ensure_words(src, src_words)

    # 4. Discover cognates and false friends.
    cognates = find_cognates(target_vocab, lexicon, emb_store, cfg)
    cognate_map = {c["tgt"]: c["form_sim"] for c in cognates}
    false_friends = find_false_friends(
        target_vocab, source_vocab, lexicon, emb_store, cfg, cognate_map=cognate_map
    )

    # 5. Assemble compact output payload.
    payload = {
        "meta": {
            "source": src,
            "target": tgt,
            "top_n": len(target_vocab),
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "stats": {
                "target_vocab_size": len(target_vocab),
                "cognates_total": len(cognates),
                "cognates_sim_70": sum(1 for c in cognates if c["form_sim"] >= 0.70),
                "cognates_exact": sum(1 for c in cognates if c["exact"]),
                "false_friends_total": len(false_friends),
            },
        },
        "cognates": cognates,
        "false_friends": false_friends,
    }

    # 6. Write pair JSON and update manifest.
    cfg.output_dir.mkdir(parents=True, exist_ok=True)
    out_path = cfg.output_dir / f"{src}-{tgt}.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    update_manifest(cfg.output_dir)

    return payload


def update_manifest(output_dir: Path) -> dict[str, Any]:
    """Scan output_dir for `{src}-{tgt}.json` files and write `manifest.json`."""
    pairs: list[dict[str, Any]] = []
    lang_codes: set[str] = set()

    for path in sorted(output_dir.glob("*-*.json")):
        if path.name == "manifest.json":
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        meta = data.get("meta", {})
        src = meta.get("source")
        tgt = meta.get("target")
        if not src or not tgt:
            continue
        lang_codes.add(src)
        lang_codes.add(tgt)
        pairs.append(
            {
                "source": src,
                "target": tgt,
                "file": path.name,
                "top_n": meta.get("top_n", 0),
                "stats": meta.get("stats", {}),
            }
        )

    languages_meta = {}
    for code in sorted(lang_codes):
        info = LANGUAGES.get(code)
        if info:
            languages_meta[code] = {
                "code": info.code,
                "name": info.name,
                "native_name": info.native_name,
                "color": info.color,
                "flag": info.flag,
            }
        else:
            languages_meta[code] = {
                "code": code,
                "name": code.upper(),
                "native_name": code.upper(),
                "color": "#475569",
                "flag": "🌐",
            }

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "languages": languages_meta,
        "pairs": pairs,
    }
    manifest_path = output_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return manifest
