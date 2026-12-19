"""Configuration and language metadata for VocabUp."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class LanguageInfo:
    code: str
    name: str
    native_name: str
    color: str
    flag: str


# Starter Latin-script languages; the pipeline itself works with any language
# supported by wordfreq + simplemma + MUSE.
LANGUAGES: dict[str, LanguageInfo] = {
    "es": LanguageInfo(code="es", name="Spanish", native_name="Español", color="#e11d48", flag="🇪🇸"),
    "fr": LanguageInfo(code="fr", name="French", native_name="Français", color="#2563eb", flag="🇫🇷"),
    "en": LanguageInfo(code="en", name="English", native_name="English", color="#059669", flag="🇬🇧"),
    "it": LanguageInfo(code="it", name="Italian", native_name="Italiano", color="#d97706", flag="🇮🇹"),
    "pt": LanguageInfo(code="pt", name="Portuguese", native_name="Português", color="#7c3aed", flag="🇵🇹"),
    "de": LanguageInfo(code="de", name="German", native_name="Deutsch", color="#0891b2", flag="🇩🇪"),
    "nl": LanguageInfo(code="nl", name="Dutch", native_name="Nederlands", color="#ea580c", flag="🇳🇱"),
}


@dataclass(frozen=True)
class PipelineConfig:
    top_n: int = 5000
    min_word_len: int = 3
    source_pool_size: int = 15000

    # Cognate thresholds
    min_cognate_form_sim: float = 0.50
    min_cognate_sem_sim: float = 0.45
    min_src_zipf: float = 3.0
    min_exact_src_zipf: float = 3.4

    # False-friend thresholds (tuned for high precision)
    min_false_friend_form_sim: float = 0.76
    max_false_friend_sem_sim: float = 0.42
    min_false_friend_zipf: float = 3.3
    max_true_cognate_sim_for_ff: float = 0.75
    max_false_friends: int = 200

    # Default ROI score weighting: roi = norm_zipf^alpha * form_sim^beta
    roi_freq_weight: float = 0.5
    roi_sim_weight: float = 0.5

    # Embedding model
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

    # Paths
    cache_dir: Path = Path(".cache")
    output_dir: Path = Path("docs/data")


MUSE_BASE_URL = "https://dl.fbaipublicfiles.com/arrival/dictionaries"
