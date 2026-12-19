"""Unit tests for cognate discovery and false-friend detection logic."""

import numpy as np

from vocabup.config import PipelineConfig
from vocabup.lexicon import BilingualLexicon
from vocabup.pipeline import find_cognates, find_false_friends
from vocabup.vocab import VocabEntry


class MockEmbeddingStore:
    """Deterministic in-memory embedding store for unit testing."""

    def __init__(self, vectors: dict[tuple[str, str], list[float]]) -> None:
        self._vecs = {
            k: np.array(v, dtype=np.float32) / np.linalg.norm(v)
            for k, v in vectors.items()
        }

    def cosine_similarity(self, lang_a: str, word_a: str, lang_b: str, word_b: str) -> float:
        va = self._vecs.get((lang_a, word_a))
        vb = self._vecs.get((lang_b, word_b))
        if va is None or vb is None:
            return 0.0
        return round(float(np.dot(va, vb)), 4)


def test_find_cognates_selects_highest_form_sim_true_translation() -> None:
    cfg = PipelineConfig()
    target_vocab = [
        VocabEntry(lemma="véhicule", zipf=5.1, rank=1),
        VocabEntry(lemma="voiture", zipf=5.6, rank=2),
    ]
    lexicon = BilingualLexicon(
        src="es",
        tgt="fr",
        tgt_to_src={
            "véhicule": {"vehículo", "coche"},
            "voiture": {"coche", "auto"},
        },
        src_to_tgt={
            "vehículo": {"véhicule"},
            "coche": {"voiture", "véhicule"},
            "auto": {"voiture"},
        },
        mutual_pairs={("vehículo", "véhicule"), ("coche", "voiture")},
    )
    emb = MockEmbeddingStore(
        {
            ("fr", "véhicule"): [1.0, 0.0],
            ("es", "vehículo"): [0.99, 0.1],
            ("es", "coche"): [0.95, 0.2],
            ("fr", "voiture"): [0.96, 0.15],
            ("es", "auto"): [0.90, 0.3],
        }
    )

    cognates = find_cognates(target_vocab, lexicon, emb, cfg)
    assert len(cognates) == 1
    assert cognates[0]["tgt"] == "véhicule"
    assert cognates[0]["src"] == "vehículo"
    assert cognates[0]["form_sim"] > 0.85


def test_find_false_friends_flags_divergent_lookalike_and_skips_true_translation() -> None:
    cfg = PipelineConfig(min_false_friend_form_sim=0.70, max_false_friend_sem_sim=0.45)
    target_vocab = [
        VocabEntry(lemma="librairie", zipf=4.5, rank=1),
        VocabEntry(lemma="important", zipf=5.8, rank=2),
    ]
    source_vocab = [
        VocabEntry(lemma="library", zipf=5.2, rank=1),
        VocabEntry(lemma="bookstore", zipf=4.1, rank=2),
        VocabEntry(lemma="important", zipf=6.0, rank=3),
    ]
    lexicon = BilingualLexicon(
        src="en",
        tgt="fr",
        tgt_to_src={
            "librairie": {"bookstore"},
            "important": {"important"},
        },
        src_to_tgt={
            "bookstore": {"librairie"},
            "library": {"bibliothèque"},
            "important": {"important"},
        },
        mutual_pairs={
            ("bookstore", "librairie"),
            ("library", "bibliothèque"),
            ("important", "important"),
        },
    )
    emb = MockEmbeddingStore(
        {
            ("fr", "librairie"): [1.0, 0.0, 0.0],
            ("en", "bookstore"): [0.98, 0.1, 0.0],
            ("en", "library"): [0.1, 0.99, 0.0],
            ("fr", "bibliothèque"): [0.12, 0.98, 0.0],
            ("fr", "important"): [0.0, 0.0, 1.0],
            ("en", "important"): [0.0, 0.0, 1.0],
        }
    )

    ffs = find_false_friends(target_vocab, source_vocab, lexicon, emb, cfg)
    assert len(ffs) == 1
    assert ffs[0]["tgt"] == "librairie"
    assert ffs[0]["lookalike_src"] == "library"
    assert ffs[0]["actual_src"] == ["bookstore"]
    assert ffs[0]["lookalike_tgt"] == ["bibliothèque"]


def test_pivot_lexicons_composes_via_english() -> None:
    from vocabup.lexicon import pivot_lexicons

    nl_en = BilingualLexicon(
        src="nl",
        tgt="en",
        tgt_to_src={"station": {"station"}, "bicycle": {"fiets"}},
        src_to_tgt={"station": {"station"}, "fiets": {"bicycle"}},
        mutual_pairs={("station", "station"), ("fiets", "bicycle")},
    )
    en_fr = BilingualLexicon(
        src="en",
        tgt="fr",
        tgt_to_src={"station": {"station"}, "vélo": {"bicycle"}},
        src_to_tgt={"station": {"station"}, "bicycle": {"vélo"}},
        mutual_pairs={("station", "station"), ("bicycle", "vélo")},
    )

    nl_fr = pivot_lexicons(nl_en, en_fr)
    assert nl_fr.src == "nl"
    assert nl_fr.tgt == "fr"
    assert nl_fr.is_translation("station", "station")
    assert nl_fr.is_mutual("station", "station")
    assert nl_fr.is_translation("fiets", "vélo")
