"""Frequency-ranked content lemma extraction using wordfreq and simplemma."""

from __future__ import annotations

import re
from dataclasses import dataclass

import simplemma
import stopwordsiso
from wordfreq import top_n_list, zipf_frequency

# Latin letters (including accented characters) only; rejects digits, punctuation, non-Latin scripts.
_LATIN_WORD_RE = re.compile(r"^[a-zà-öø-ÿœæ]+$")


@dataclass(frozen=True)
class VocabEntry:
    lemma: str
    zipf: float
    rank: int


def is_valid_latin_token(word: str, min_len: int = 3) -> bool:
    """Return True if word is a clean lowercase Latin-script alphabetic token."""
    if len(word) < min_len:
        return False
    return bool(_LATIN_WORD_RE.match(word))


def get_stopwords(lang: str) -> set[str]:
    """Return lowercase stopwords for the given ISO-639-1 language code."""
    if stopwordsiso.has_lang(lang):
        return {w.lower() for w in stopwordsiso.stopwords(lang)}
    return set()


def lemmatize_word(word: str, lang: str) -> str:
    """Lemmatize a single word in the given language, lowercased."""
    return simplemma.lemmatize(word.lower(), lang=lang).lower()


def extract_top_lemmas(
    lang: str,
    top_n: int = 5000,
    min_word_len: int = 3,
    allowed_vocab: set[str] | None = None,
) -> list[VocabEntry]:
    """Extract top-N frequent content lemmas for a language.

    Pulls an oversampled list from wordfreq, filters stopwords and non-Latin tokens,
    lemmatizes with simplemma, deduplicates inflections by keeping max Zipf frequency,
    and optionally restricts to lemmas present in a reference lexicon (which helps
    remove proper nouns, typos, and web artifacts).
    """
    stops = get_stopwords(lang)
    # Oversample generously so filtering + lemmatization still yields top_n lemmas.
    raw_pool_size = max(top_n * 6, 30000)
    raw_words = top_n_list(lang, raw_pool_size)

    lemma_zipf: dict[str, float] = {}

    for raw in raw_words:
        token = raw.lower().strip()
        if not is_valid_latin_token(token, min_len=min_word_len):
            continue
        if token in stops:
            continue

        lemma = lemmatize_word(token, lang)
        if not is_valid_latin_token(lemma, min_len=min_word_len):
            continue
        if lemma in stops:
            continue
        if allowed_vocab is not None and lemma not in allowed_vocab:
            continue

        # Take the higher of the token's Zipf and the lemma's own Zipf.
        z = max(zipf_frequency(token, lang), zipf_frequency(lemma, lang))
        if z <= 0.0:
            continue

        prev = lemma_zipf.get(lemma)
        if prev is None or z > prev:
            lemma_zipf[lemma] = z

    ranked = sorted(lemma_zipf.items(), key=lambda kv: (-kv[1], kv[0]))[:top_n]
    return [
        VocabEntry(lemma=lemma, zipf=round(z, 3), rank=idx + 1)
        for idx, (lemma, z) in enumerate(ranked)
    ]
