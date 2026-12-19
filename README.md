# VocabUp

**Discover high-ROI cognates and avoid false friends (*faux amis*) from N source languages → 1 target language.**

VocabUp combines an **offline, language-agnostic Python NLP pipeline** with a **zero-backend static web app** (ready for GitHub Pages). If you already know Spanish and English and are learning French, VocabUp merges both source languages to show you which high-frequency French words you already almost know (e.g., *véhicule* from Spanish *vehículo*, *arriver* from English *arrive*) and warns you about lookalike traps (*actuellement*, *librairie*, *embarrassé*).

---

## How It Works

1. **Frequency-Ranked Target Lemmas (`wordfreq` + `simplemma`)**: Extracts the top $N$ (default 5,000) content lemmas in the target language, stripping stopwords, numbers, and inflections.
2. **Bilingual Lexicon Alignment (`MUSE`)**: Downloads and caches bidirectional bilingual dictionaries from Meta's MUSE archive to guarantee real translation pairs.
3. **Orthographic Form Similarity (`rapidfuzz`)**: Computes diacritic-stripped and lightly phonetically normalized similarity (handling correspondences like `ph ↔ f`, doubled consonants, and shared stems).
4. **Cross-Lingual Semantic Verification (`sentence-transformers`)**: Uses `paraphrase-multilingual-MiniLM-L12-v2` (cached per language) to verify true cognates and detect high-precision **false friends** (high form similarity, not a translation, low semantic similarity).
5. **Client-Side N → 1 Merging (`docs/`)**: Each pair is exported as a compact JSON file (`docs/data/{src}-{tgt}.json`). The static web app loads any combination of source languages and merges them in the browser.

---

## Quick Start

### 1. Install Dependencies

```bash
uv sync --extra dev
```

### 2. Build Datasets

Build a single pair:
```bash
uv run vocabup build --src es --tgt fr --top-n 5000
```

Build a batch of source languages for a target language:
```bash
uv run vocabup build-batch --sources es,en,it,pt --tgt fr --top-n 5000
```

Inspect N → 1 coverage, top cognates, and false friends in the terminal:
```bash
uv run vocabup inspect --sources es,en --tgt fr
uv run vocabup inspect --sources es,en,it,pt --tgt fr
```

### 3. Run the Static Web App Locally

```bash
python3 -m http.server -d docs 8080
```

Then open `http://localhost:8080` in your browser.

### 4. Publish on GitHub Pages

In your GitHub repository settings:
1. Go to **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/docs`, then save.

---

## Running Tests

```bash
uv run pytest -v
```
