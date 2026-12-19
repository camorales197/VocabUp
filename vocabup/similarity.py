"""Orthographic form similarity, ROI scoring, and cached multilingual embeddings."""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path
from typing import Iterable

import numpy as np
from rapidfuzz.distance import JaroWinkler, Levenshtein

_LIGATURES = str.maketrans({"œ": "oe", "æ": "ae", "ß": "ss"})
_DOUBLE_CONSONANT_RE = re.compile(r"([bcdfghjklmnpqrstvwxz])\1+")


def normalize_latin(word: str) -> str:
    """Lowercase, expand common Latin ligatures, and strip diacritics."""
    text = word.lower().strip().translate(_LIGATURES)
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def phonetic_simplify(word: str) -> str:
    """Apply light cross-Latin spelling normalization for cognate comparison.

    Helps recognize regular spelling correspondences like ph<->f (telephone/telefono),
    qu/ck<->k, and doubled consonants (possible/posible, different/diferente).
    """
    text = normalize_latin(word)
    text = text.replace("ph", "f").replace("qu", "k").replace("ck", "k")
    text = _DOUBLE_CONSONANT_RE.sub(r"\1", text)
    return text


def compute_form_similarity(word_a: str, word_b: str) -> float:
    """Compute orthographic cognate similarity in [0.0, 1.0].

    Blends accent-stripped Levenshtein similarity, phonetically simplified
    Levenshtein similarity, and Jaro-Winkler similarity (which rewards shared stems).
    """
    n_a = normalize_latin(word_a)
    n_b = normalize_latin(word_b)
    if not n_a or not n_b:
        return 0.0
    if n_a == n_b:
        return 1.0

    p_a = phonetic_simplify(word_a)
    p_b = phonetic_simplify(word_b)

    lev_norm = Levenshtein.normalized_similarity(n_a, n_b)
    lev_phon = Levenshtein.normalized_similarity(p_a, p_b)
    jw_norm = JaroWinkler.similarity(n_a, n_b)

    score = 0.55 * lev_norm + 0.25 * lev_phon + 0.20 * jw_norm
    return round(min(0.99, max(0.0, score)), 4)


def is_exact_match(word_a: str, word_b: str) -> bool:
    """Return True if two words are identical after diacritic stripping."""
    return normalize_latin(word_a) == normalize_latin(word_b)


def compute_roi_score(
    zipf: float,
    form_sim: float,
    zipf_min: float = 2.5,
    zipf_max: float = 6.5,
    freq_weight: float = 0.5,
    sim_weight: float = 0.5,
) -> float:
    """Compute learning ROI score in [0.0, 1.0] combining frequency and form similarity."""
    total_w = freq_weight + sim_weight
    if total_w <= 0:
        return round(form_sim, 4)
    alpha = freq_weight / total_w
    beta = sim_weight / total_w

    norm_zipf = (zipf - zipf_min) / max(1e-6, (zipf_max - zipf_min))
    norm_zipf = min(1.0, max(0.05, norm_zipf))
    sim_clamped = min(1.0, max(0.0, form_sim))

    roi = (norm_zipf ** alpha) * (sim_clamped ** beta)
    return round(float(roi), 4)


class EmbeddingStore:
    """Caches normalized multilingual word embeddings per language on disk."""

    def __init__(self, model_name: str, cache_dir: Path) -> None:
        self.model_name = model_name
        self.cache_dir = cache_dir / "embeddings"
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._model = None
        self._lang_cache: dict[str, dict[str, np.ndarray]] = {}

    @property
    def _model_slug(self) -> str:
        return re.sub(r"[^a-zA-Z0-9_-]+", "_", self.model_name)

    def _cache_path(self, lang: str) -> Path:
        return self.cache_dir / f"{self._model_slug}__{lang}.npz"

    def _load_model(self):
        if self._model is None:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(self.model_name)
        return self._model

    def _load_lang_disk(self, lang: str) -> dict[str, np.ndarray]:
        if lang in self._lang_cache:
            return self._lang_cache[lang]

        path = self._cache_path(lang)
        mapping: dict[str, np.ndarray] = {}
        if path.exists():
            data = np.load(path, allow_pickle=False)
            words = data["words"].tolist()
            vectors = data["vectors"]
            for w, vec in zip(words, vectors):
                mapping[w] = vec
        self._lang_cache[lang] = mapping
        return mapping

    def _save_lang_disk(self, lang: str) -> None:
        mapping = self._lang_cache.get(lang, {})
        if not mapping:
            return
        words = np.array(list(mapping.keys()), dtype=str)
        vectors = np.stack(list(mapping.values())).astype(np.float32)
        np.savez_compressed(self._cache_path(lang), words=words, vectors=vectors)

    def ensure_words(self, lang: str, words: Iterable[str]) -> dict[str, np.ndarray]:
        """Ensure all requested words for `lang` have cached unit-norm embeddings."""
        mapping = self._load_lang_disk(lang)
        missing = sorted({w for w in words if w not in mapping})
        if missing:
            model = self._load_model()
            encoded = model.encode(
                missing,
                batch_size=256,
                normalize_embeddings=True,
                show_progress_bar=False,
                convert_to_numpy=True,
            )
            for w, vec in zip(missing, encoded):
                mapping[w] = vec.astype(np.float32)
            self._save_lang_disk(lang)
        return mapping

    def cosine_similarity(
        self,
        lang_a: str,
        word_a: str,
        lang_b: str,
        word_b: str,
    ) -> float:
        """Compute cosine similarity between two cached word embeddings."""
        vec_a = self._lang_cache.get(lang_a, {}).get(word_a)
        vec_b = self._lang_cache.get(lang_b, {}).get(word_b)
        if vec_a is None or vec_b is None:
            return 0.0
        return round(float(np.dot(vec_a, vec_b)), 4)
