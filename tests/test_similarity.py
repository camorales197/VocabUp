"""Unit tests for Latin normalization, form similarity, and ROI scoring."""

from vocabup.similarity import (
    compute_form_similarity,
    compute_roi_score,
    is_exact_match,
    normalize_latin,
    phonetic_simplify,
)


def test_normalize_latin_strips_diacritics_and_ligatures() -> None:
    assert normalize_latin("Véhicule") == "vehicule"
    assert normalize_latin("Vehículo") == "vehiculo"
    assert normalize_latin("cœur") == "coeur"
    assert normalize_latin("Straße") == "strasse"


def test_phonetic_simplify_handles_common_latin_correspondences() -> None:
    assert phonetic_simplify("téléphone") == "telefone"
    assert phonetic_simplify("teléfono") == "telefono"
    assert phonetic_simplify("possible") == "posible"
    assert phonetic_simplify("posible") == "posible"


def test_form_similarity_orders_cognates_above_non_cognates() -> None:
    sim_vehicule = compute_form_similarity("vehículo", "véhicule")
    sim_voiture = compute_form_similarity("coche", "voiture")
    assert sim_vehicule > 0.85
    assert sim_voiture < 0.35
    assert sim_vehicule > sim_voiture


def test_exact_match_ignores_accents_and_case() -> None:
    assert is_exact_match("animal", "animal")
    assert is_exact_match("café", "cafe")
    assert not is_exact_match("vehículo", "véhicule")


def test_roi_score_balances_frequency_and_similarity() -> None:
    common_cognate = compute_roi_score(zipf=5.8, form_sim=0.90)
    rare_cognate = compute_roi_score(zipf=2.8, form_sim=0.95)
    common_non_cognate = compute_roi_score(zipf=5.8, form_sim=0.25)

    assert common_cognate > rare_cognate
    assert common_cognate > common_non_cognate
