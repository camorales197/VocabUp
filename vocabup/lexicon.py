"""MUSE bilingual dictionary downloader, cache, and loader."""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

import requests

from vocabup.config import MUSE_BASE_URL
from vocabup.vocab import is_valid_latin_token, lemmatize_word


@dataclass
class BilingualLexicon:
    src: str
    tgt: str
    tgt_to_src: dict[str, set[str]]
    src_to_tgt: dict[str, set[str]]
    mutual_pairs: set[tuple[str, str]]  # (src_lemma, tgt_lemma)

    def is_translation(self, src_word: str, tgt_word: str) -> bool:
        """Return True if src_word and tgt_word are linked in either direction."""
        return (
            src_word in self.tgt_to_src.get(tgt_word, ())
            or tgt_word in self.src_to_tgt.get(src_word, ())
        )

    def is_mutual(self, src_word: str, tgt_word: str) -> bool:
        return (src_word, tgt_word) in self.mutual_pairs


def download_muse_dict(src: str, tgt: str, cache_dir: Path) -> Path:
    """Download and cache a MUSE bilingual dictionary file `{src}-{tgt}.txt`."""
    muse_dir = cache_dir / "muse"
    muse_dir.mkdir(parents=True, exist_ok=True)
    dest = muse_dir / f"{src}-{tgt}.txt"
    if dest.exists() and dest.stat().st_size > 0:
        return dest

    url = f"{MUSE_BASE_URL}/{src}-{tgt}.txt"
    resp = requests.get(url, timeout=60)
    resp.raise_for_status()
    dest.write_bytes(resp.content)
    return dest


def _parse_muse_file(
    path: Path,
    left_lang: str,
    right_lang: str,
    min_word_len: int = 3,
) -> set[tuple[str, str]]:
    """Parse a MUSE file into clean, lemmatized (left, right) pairs."""
    pairs: set[tuple[str, str]] = set()
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            parts = line.strip().split()
            if len(parts) != 2:
                continue
            w_left, w_right = parts[0].lower(), parts[1].lower()
            if not (
                is_valid_latin_token(w_left, min_len=min_word_len)
                and is_valid_latin_token(w_right, min_len=min_word_len)
            ):
                continue

            l_lemma = lemmatize_word(w_left, left_lang)
            r_lemma = lemmatize_word(w_right, right_lang)
            if (
                is_valid_latin_token(l_lemma, min_len=min_word_len)
                and is_valid_latin_token(r_lemma, min_len=min_word_len)
            ):
                pairs.add((l_lemma, r_lemma))
    return pairs


def load_bilingual_lexicon(
    src: str,
    tgt: str,
    cache_dir: Path,
    min_word_len: int = 3,
) -> BilingualLexicon:
    """Load both `{src}-{tgt}` and `{tgt}-{src}` MUSE dictionaries into a unified lexicon."""
    fwd_path = download_muse_dict(src, tgt, cache_dir)
    rev_path = download_muse_dict(tgt, src, cache_dir)

    fwd_pairs = _parse_muse_file(fwd_path, src, tgt, min_word_len=min_word_len)
    rev_raw = _parse_muse_file(rev_path, tgt, src, min_word_len=min_word_len)
    rev_pairs = {(s, t) for (t, s) in rev_raw}

    tgt_to_src: dict[str, set[str]] = defaultdict(set)
    src_to_tgt: dict[str, set[str]] = defaultdict(set)

    all_pairs = fwd_pairs | rev_pairs
    for s_word, t_word in all_pairs:
        tgt_to_src[t_word].add(s_word)
        src_to_tgt[s_word].add(t_word)

    mutual_pairs = fwd_pairs & rev_pairs

    return BilingualLexicon(
        src=src,
        tgt=tgt,
        tgt_to_src=dict(tgt_to_src),
        src_to_tgt=dict(src_to_tgt),
        mutual_pairs=mutual_pairs,
    )
