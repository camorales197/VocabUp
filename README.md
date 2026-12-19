# VocabUp

**Learn the vocabulary you almost already know — from N known languages to 1 target language.**

🌐 **Live Web App:** [https://camorales197.github.io/VocabUp/](https://camorales197.github.io/VocabUp/)

VocabUp is an open-source, offline-first NLP pipeline and static web application that discovers **high-ROI cognates** (common target-language words that look and mean nearly the same as words in languages you already speak) and flags **false friends** (*faux amis*) across **7 European languages** (`ES`, `FR`, `EN`, `IT`, `PT`, `DE`, `NL` — 42 directed pairs, **441 N → 1 combinations**).

---

## For Language Learners (User Guide)

### Why VocabUp?
When learning a new language, not all words cost the same mental effort:
- If you speak **Spanish** and are learning **French**, *voiture* ("car") is completely new—you have to memorize it from scratch.
- **Véhicule**, on the other hand, is practically identical to Spanish *vehículo* (and English *vehicle*). It is almost **free vocabulary**.
- At the same time, purely matching similar spellings surfaces obscure technical jargon (*oto-rhino-laryngologiste*) and **false friends** (*grève* looks like Spanish *grave*, but actually means *huelga* / "strike").

VocabUp balances **everyday usefulness (word frequency)** against **ease of recall (spelling similarity)** while verifying **true meaning**, so you can rapidly unlock thousands of high-frequency words you already half-know.

### The N → 1 Multilingual Advantage
Most tools only compare 1 language to 1 language. If you already speak more than one language—say **Spanish + English** while learning **French**—each language unlocks a different slice of vocabulary:
- **Spanish** unlocks *véhicule* (*vehículo*), *semaine* (*semana*), *bibliothèque* (*biblioteca*).
- **English** unlocks *arriver* (*arrive*, vs. Spanish *llegar*), *table* (*table*, vs. Spanish *mesa*), *voyage*, *chance*.
- Adding **Italian** even unlocks French’s #1 most frequent verb (*faire* ← *fare*).

Across the **top 5,000 French lemmas** (at ≥ 70% form similarity):
| Languages You Know | French Words Unlocked | Coverage |
| :--- | :---: | :---: |
| **ES → FR** | 2,705 / 5,000 | **54.1%** |
| **EN → FR** | 2,786 / 5,000 | **55.7%** |
| **ES + EN → FR** | 3,626 / 5,000 | **72.5%** |
| **ES + EN + IT + PT → FR** | 4,018 / 5,000 | **80.4%** |

### How to Use the Web App
1. Open **[camorales197.github.io/VocabUp](https://camorales197.github.io/VocabUp/)**.
2. **Pick your target language** (the language you are learning) and **toggle 1 to N known languages**—or click one of the quick presets (`ES → FR`, `ES + EN → FR`, `All 6 → FR`, etc.).
3. **Explore Cognates (Easy Wins)**:
   - Filter by **Frequency Tier** (`Top 1,000`, `Top 2,500`, `Top 5,000`).
   - Adjust **Min Form Similarity** (e.g., 70%–90%) to focus on easier or slightly trickier cognates.
   - Slide **Ranking Focus** between **Similarity** and **Frequency** to re-rank words live.
   - Toggle **Hide exact identical words** if you want to skip words like *animal* or *moment* and focus on near-cognates.
4. **Check the False Friends Tab (Watch Out!)**:
   - Lists high-frequency lookalikes that mean something completely different, along with their **actual meaning**.
   - **Cross-Language Notes**: Automatically highlights when a word is a trap in one of your languages but a **true friend** in another (for example, French *amour* ≠ English *armour*, with a green note: `✓ True friend in ES: amor`).
5. **Study Offline**: Click **Export CSV** or **Export Anki (`.tsv`)** to import your filtered list directly into Anki or any flashcard app.

### 📬 Daily Study Digest (via GitHub Issues)
Prefer a bite-sized daily nudge in your inbox instead of opening the app? VocabUp runs a free daily GitHub Action (`.github/workflows/daily-digest.yml`) that posts **10 high-ROI cognates + 2 false friends + a 30-second self-test** every morning at **07:00 UTC** to language-specific GitHub Issues.

- **How to subscribe:**
  1. Browse open [`daily-digest` issues](https://github.com/camorales197/VocabUp/issues?q=is%3Aissue+is%3Aopen+label%3Adaily-digest) (starting with **`🇫🇷 Daily French Study Digest (from 🇪🇸 ES + 🇬🇧 EN + 🇮🇹 IT + 🇵🇹 PT)`**).
  2. Click **Subscribe** in the right-hand sidebar of the issue to receive daily GitHub/email notifications.
- **Want a different language setup?** (e.g., `ES + EN + FR → NL` or `EN → DE`):
  - **Option 1:** [Open a quick issue](https://github.com/camorales197/VocabUp/issues/new?title=Request+daily+digest:+%5Bsources%5D+%E2%86%92+%5Btarget%5D) telling us your known languages and target language.
  - **Option 2 (PR):** Add a new entry under `matrix.digest` in [`.github/workflows/daily-digest.yml`](.github/workflows/daily-digest.yml) — the workflow automatically creates the issue on its next run and posts daily comments to it.

---

## Technical Details (Architecture & NLP Pipeline)

VocabUp is designed as a **two-stage, zero-backend architecture**: an offline Python NLP pipeline precomputes compact pairwise JSON files, and a vanilla ES-module web app merges any N source languages client-side on GitHub Pages (\$0 hosting, <100ms load times).

```mermaid
flowchart LR
    subgraph Offline["Offline Python NLP Pipeline (vocabup/)"]
        WF["wordfreq + simplemma\nTop 5,000 target lemmas"]
        MUSE["MUSE Bilingual Dicts\n+ Auto English Pivot"]
        EMB["Multilingual Embeddings\nMiniLM-L12-v2 (cached)"]
        SIM["Latin Form Similarity\nrapidfuzz + phonetic norm"]
        EXP["Pairwise JSON Export\ndocs/data/{src}-{tgt}.json"]

        WF --> SIM
        MUSE --> SIM
        WF --> EMB
        MUSE --> EXP
        SIM --> EXP
        EMB --> EXP
    end

    subgraph Static["Static Web App (docs/ -> GitHub Pages)"]
        UI["N -> 1 Picker &\nLive Sliders"]
        MERGE["Client-Side N -> 1\nCognate & False-Friend Merger"]
        ANKI["CSV / Anki TSV Export"]

        EXP -->|"Static JSON"| MERGE
        UI --> MERGE
        MERGE --> ANKI
    end
```

### 1. Frequency-Ranked Target Lemma Extraction (`vocabup/vocab.py`)
- Oversamples high-frequency tokens from [`wordfreq`](https://github.com/rspeer/wordfreq) (Zipf log-frequency scale from subtitles, Wikipedia, news, and books).
- Filters non-Latin tokens, short tokens (`len < 3`), and language-specific stopwords (`stopwordsiso`).
- Lemmatizes with [`simplemma`](https://github.com/adbar/simplemma) and deduplicates inflections by keeping the maximum Zipf frequency per lemma.
- Restricts to lemmas present in the bilingual lexicon to remove proper-noun noise and web typos, yielding the top $N$ (default `5,000`) content lemmas.

### 2. Bilingual Lexicon Alignment & English-Pivot Fallback (`vocabup/lexicon.py`)
- Downloads and caches both `{src}-{tgt}.txt` and `{tgt}-{src}.txt` from Meta's **MUSE** bilingual dictionaries into `.cache/muse/`.
- Merges both directions and flags **mutual translations** (pairs appearing in both directions) for higher confidence.
- **Automatic English-Pivot Fallback**: When MUSE does not publish a direct pair (e.g., `nl-fr` or `nl-es`), the loader automatically composes `src ↔ en` and `en ↔ tgt`, prioritizing mutual links and capping high-degree polysemous hubs (`len <= 8`). Any residual polysemy is filtered out by downstream semantic embeddings.

### 3. Orthographic Form Similarity & ROI Scoring (`vocabup/similarity.py`)
- **Normalization**: Expands common Latin ligatures (`œ → oe`, `æ → ae`, `ß → ss`) and strips diacritics via Unicode NFKD (`é → e`, `ñ → n`, `ç → c`).
- **Light Phonetic Simplification**: Maps common cross-Latin spelling correspondences (`ph → f`, `qu/ck → k`, doubled consonants collapsed) so cognates like *téléphone* / *teléfono* or *possible* / *posible* are not unfairly penalized.
- **Blended Form Similarity** ($\in [0, 1]$):
  - Returns `1.0` for exact diacritic-stripped matches.
  - Otherwise blends normalized Levenshtein similarity on normalized forms (`0.55`), normalized Levenshtein on phonetically simplified forms (`0.25`), and Jaro-Winkler similarity (`0.20`, rewarding shared stems).
- **Learning ROI Score**:
  $$\text{ROI}(w_{\text{tgt}}, w_{\text{src}}) = \text{norm\_zipf}(w_{\text{tgt}})^{\alpha} \cdot \text{form\_sim}(w_{\text{src}}, w_{\text{tgt}})^{1-\alpha}$$
  Default $\alpha = 0.5$ offline; recomputed dynamically in the browser as the user drags the Frequency/Similarity slider.

### 4. Semantic Verification & Noise Filtering (`vocabup/pipeline.py`)
- Uses `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` with per-language `.npz` embedding caches in `.cache/embeddings/`.
- **Source-Language Frequency Floor**: Candidate source translations must satisfy $\text{Zipf}_{\text{src}} \ge 3.0$ (and $\ge 3.4$ for exact matches). This eliminates a classic MUSE artifact where rare foreign loanwords cited on Wikipedia (e.g., French *faire* or *homme* appearing in English text) would otherwise masquerade as English cognates.
- **Semantic Threshold**: Every cognate pair must pass $\cos(\mathbf{e}_{\text{src}}, \mathbf{e}_{\text{tgt}}) \ge 0.45$.

### 5. High-Precision False-Friend Detection (`vocabup/pipeline.py`)
To avoid noisy coincidental lookalikes, a pair $(w_{\text{src}}, w_{\text{tgt}})$ is flagged as a false friend only if **all** of the following hold:
1. **No Strong True Cognate**: $w_{\text{tgt}}$ does not already have a true cognate in `src` with `form_sim >= 0.75` (prevents flagging *élection* vs. *electron* when *election* is an exact cognate).
2. **Shared Onset**: Both normalized words start with the same letter (eliminates coincidental rhymes like *hiver*/*liver* or *bruit*/*fruit*).
3. **Not a Translation**: Not linked in either direction of the MUSE lexicon.
4. **High Surface Similarity**: Exact match (`1.0`) for 4-letter words; `form_sim >= 0.76` (and at least `+0.10` closer than any true translation) for 5+ letter words.
5. **Divergent Semantics**: $\cos(\mathbf{e}_{\text{src}}, \mathbf{e}_{\text{tgt}}) \le 0.42$, and the lookalike is also semantically distant ($\cos < 0.60$) from the target word's actual source translations.

### 6. Client-Side N → 1 Merging (`docs/app.js`)
- Precomputing $K(K-1)$ pairwise files (`docs/data/{src}-{tgt}.json`, ~19 MB total for 7 languages / 42 pairs) unlocks $K(2^{K-1} - 1)$ N-to-1 combinations in the browser.
- When a user selects $N$ source languages, the browser fetches and caches those $N$ JSON files in parallel, keeps all source bridges per target lemma, picks the best bridge by `(form_sim, sem_sim)`, and cross-checks false friends against true cognates in the other selected languages.

---

## Local Development & CLI

### Setup
```bash
uv sync --extra dev
```

### Build Datasets
```bash
# Single pair
uv run vocabup build --src es --tgt fr --top-n 5000

# Multiple sources for one target
uv run vocabup build-batch --sources es,en,it,pt --tgt fr --top-n 5000

# All directed pairs for a set of languages (skipping already-built pairs)
uv run vocabup build-all --langs es,fr,en,it,pt,de,nl --top-n 5000 --skip-existing
```

### Inspect Coverage & Quality in the Terminal
```bash
uv run vocabup inspect --sources es,en --tgt fr
uv run vocabup inspect --sources es,en,it,pt --tgt fr
```

### Run Tests & Local Preview
```bash
uv run pytest -v
python3 -m http.server -d docs 8080
```

### Extending to New Languages
Any Latin-script language supported by `wordfreq`, `simplemma`, and MUSE (e.g., `ca`, `ro`, `sv`, `da`, `no`, `pl`) can be added by:
1. Optionally adding its display name and badge color to `LANGUAGES` in [`vocabup/config.py`](vocabup/config.py).
2. Running `uv run vocabup build` / `build-all` and committing the updated `docs/data/` files—the web app auto-discovers new pairs from `docs/data/manifest.json`.
