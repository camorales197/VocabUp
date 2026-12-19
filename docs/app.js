const PAGE_SIZE = 75;
const STORAGE_KEY = "vocabup_state_v2";

// Crisp inline SVG flags so real colored flags render identically on Windows, macOS, Linux & mobile.
const FLAG_SVGS = {
  es: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#AA151B"/><rect y="4" width="24" height="8" fill="#F1BF00"/></svg>`,
  fr: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" fill="#002395"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#ED2939"/></svg>`,
  en: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="16" fill="#012169"/><path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFF" stroke-width="3.2"/><path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" stroke-width="1.6"/><path d="M12,0 V16 M0,8 H24" stroke="#FFF" stroke-width="5"/><path d="M12,0 V16 M0,8 H24" stroke="#C8102E" stroke-width="3"/></svg>`,
  it: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="8" height="16" fill="#009246"/><rect x="8" width="8" height="16" fill="#FFFFFF"/><rect x="16" width="8" height="16" fill="#CE2B37"/></svg>`,
  pt: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="9.6" height="16" fill="#006600"/><rect x="9.6" width="14.4" height="16" fill="#FF0000"/><circle cx="9.6" cy="8" r="3" fill="#FFCC00"/></svg>`,
  de: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="5.34" fill="#000000"/><rect y="5.33" width="24" height="5.34" fill="#DD0000"/><rect y="10.66" width="24" height="5.34" fill="#FFCE00"/></svg>`,
  nl: `<svg viewBox="0 0 24 16" aria-hidden="true"><rect width="24" height="5.34" fill="#AE1C28"/><rect y="5.33" width="24" height="5.34" fill="#FFFFFF"/><rect y="10.66" width="24" height="5.34" fill="#21468B"/></svg>`,
};

function flagSvg(code, large = false) {
  const svg = FLAG_SVGS[code];
  const cls = large ? "flag-svg flag-svg-lg" : "flag-svg";
  if (!svg) return `<span class="flag-icon">🌐</span>`;
  return `<span class="flag-icon">${svg.replace("<svg ", `<svg class="${cls}" `)}</span>`;
}

const SPEECH_LOCALES = {
  fr: "fr-FR",
  es: "es-ES",
  en: "en-US",
  it: "it-IT",
  pt: "pt-PT",
  de: "de-DE",
  nl: "nl-NL",
};

// High-frequency noise words (web brands, English function words, proper nouns)
// filtered out of active study modes (Daily 10 & Quiz) so every card feels worthwhile.
const STUDY_NOISE = new Set([
  "the", "and", "for", "new", "http", "www", "com", "org", "html", "pdf",
  "facebook", "youtube", "twitter", "google", "instagram", "wikipedia",
  "john", "david", "paul", "jean", "pierre", "marc", "paris", "france",
  "london", "york", "berlin", "madrid", "roma", "amsterdam", "brussels",
]);

// Curated suffix pattern rules across Latin-script European languages.
// Automatically matched against the user's active source -> target pairs!
const PATTERN_RULES = [
  { id: "es_cion_fr_tion", src: "es", tgt: "fr", sSuf: "ción", tSuf: "tion", label: "-ción → -tion" },
  { id: "es_dad_fr_te", src: "es", tgt: "fr", sSuf: "dad", tSuf: "té", label: "-dad → -té" },
  { id: "es_mente_fr_ment", src: "es", tgt: "fr", sSuf: "mente", tSuf: "ment", label: "-mente → -ment" },
  { id: "es_ico_fr_ique", src: "es", tgt: "fr", sSuf: "ico", tSuf: "ique", label: "-ico → -ique" },
  { id: "es_oso_fr_eux", src: "es", tgt: "fr", sSuf: "oso", tSuf: "eux", label: "-oso → -eux" },
  { id: "es_ia_fr_ie", src: "es", tgt: "fr", sSuf: "ia", tSuf: "ie", label: "-ia → -ie" },
  { id: "es_ar_fr_er", src: "es", tgt: "fr", sSuf: "ar", tSuf: "er", label: "-ar → -er" },
  { id: "es_o_fr_e", src: "es", tgt: "fr", sSuf: "o", tSuf: "e", label: "-o → -e" },
  { id: "en_ty_fr_te", src: "en", tgt: "fr", sSuf: "ty", tSuf: "té", label: "-ty → -té" },
  { id: "en_ic_fr_ique", src: "en", tgt: "fr", sSuf: "ic", tSuf: "ique", label: "-ic → -ique" },
  { id: "en_ous_fr_eux", src: "en", tgt: "fr", sSuf: "ous", tSuf: "eux", label: "-ous → -eux" },
  { id: "en_y_fr_ie", src: "en", tgt: "fr", sSuf: "y", tSuf: "ie", label: "-y → -ie" },
  { id: "it_zione_fr_tion", src: "it", tgt: "fr", sSuf: "zione", tSuf: "tion", label: "-zione → -tion" },
  { id: "it_ta_fr_te", src: "it", tgt: "fr", sSuf: "tà", tSuf: "té", label: "-tà → -té" },
  { id: "pt_cao_fr_tion", src: "pt", tgt: "fr", sSuf: "ção", tSuf: "tion", label: "-ção → -tion" },
  { id: "pt_dade_fr_te", src: "pt", tgt: "fr", sSuf: "dade", tSuf: "té", label: "-dade → -té" },
  // Dutch target patterns
  { id: "en_tion_nl_tie", src: "en", tgt: "nl", sSuf: "tion", tSuf: "tie", label: "-tion → -tie" },
  { id: "es_cion_nl_tie", src: "es", tgt: "nl", sSuf: "ción", tSuf: "tie", label: "-ción → -tie" },
  { id: "fr_tion_nl_tie", src: "fr", tgt: "nl", sSuf: "tion", tSuf: "tie", label: "-tion → -tie" },
  { id: "en_ic_nl_isch", src: "en", tgt: "nl", sSuf: "ic", tSuf: "isch", label: "-ic → -isch" },
  { id: "en_ty_nl_teit", src: "en", tgt: "nl", sSuf: "ty", tSuf: "teit", label: "-ty → -teit" },
  { id: "de_ung_nl_ing", src: "de", tgt: "nl", sSuf: "ung", tSuf: "ing", label: "-ung → -ing" },
  { id: "de_heit_nl_heid", src: "de", tgt: "nl", sSuf: "heit", tSuf: "heid", label: "-heit → -heid" },
  // Spanish / Italian / Portuguese / German targets
  { id: "fr_tion_es_cion", src: "fr", tgt: "es", sSuf: "tion", tSuf: "ción", label: "-tion → -ción" },
  { id: "en_tion_es_cion", src: "en", tgt: "es", sSuf: "tion", tSuf: "ción", label: "-tion → -ción" },
  { id: "en_ty_es_dad", src: "en", tgt: "es", sSuf: "ty", tSuf: "dad", label: "-ty → -dad" },
  { id: "es_cion_it_zione", src: "es", tgt: "it", sSuf: "ción", tSuf: "zione", label: "-ción → -zione" },
  { id: "es_cion_pt_cao", src: "es", tgt: "pt", sSuf: "ción", tSuf: "ção", label: "-ción → -ção" },
  { id: "en_tion_de_tion", src: "en", tgt: "de", sSuf: "tion", tSuf: "tion", label: "-tion → -tion" },
  { id: "en_ic_de_isch", src: "en", tgt: "de", sSuf: "ic", tSuf: "isch", label: "-ic → -isch" },
];

const state = {
  manifest: null,
  pairCache: new Map(),
  view: "setup", // "setup" | "today" | "packs" | "quiz" | "explorer"
  target: "fr",
  sources: ["es", "en"],
  dailyGoal: 10,

  // Merged datasets
  topN: 5000,
  mergedCognates: [],
  mergedFalseFriends: [],
  packs: [],

  // Explorer state
  explorerTab: "cognates",
  tier: 5000,
  minSim: 0.70,
  freqWeight: 0.5,
  hideExact: false,
  hideLearned: false,
  showAdvancedCols: false,
  search: "",
  activePackFilter: null,
  page: 1,
  sortCognates: { key: "roi", dir: "desc" },
  sortFF: { key: "danger", dir: "desc" },
  filteredCognates: [],
  filteredFalseFriends: [],

  // Flashcard session state
  fc: {
    active: false,
    title: "Daily 10",
    deck: [],
    index: 0,
    flipped: false,
    gotItCount: 0,
    autoplay: true,
    patternHint: null,
  },

  // Quiz session state
  quiz: {
    rounds: [],
    index: 0,
    score: 0,
    answered: false,
  },

  // Persisted user progress (per target language)
  progress: loadProgress(),
};

const el = {
  brandHome: document.getElementById("brand-home"),
  langPillBtn: document.getElementById("lang-pill-btn"),
  langPillText: document.getElementById("lang-pill-text"),
  langPopover: document.getElementById("lang-popover"),
  targetSelect: document.getElementById("target-select"),
  sourceChips: document.getElementById("source-chips"),
  presetButtons: document.getElementById("preset-buttons"),
  btnOpenSetup: document.getElementById("btn-open-setup"),
  headerStreak: document.getElementById("header-streak"),
  headerLearned: document.getElementById("header-learned"),
  globalStatus: document.getElementById("global-status"),

  // Setup Landing Page
  setupTargetGrid: document.getElementById("setup-target-grid"),
  setupSourceGrid: document.getElementById("setup-source-grid"),
  setupGoalPills: document.getElementById("setup-goal-pills"),
  setupSummary: document.getElementById("setup-summary"),
  btnSetupStart: document.getElementById("btn-setup-start"),

  // Views
  views: {
    setup: document.getElementById("view-setup"),
    today: document.getElementById("view-today"),
    packs: document.getElementById("view-packs"),
    quiz: document.getElementById("view-quiz"),
    explorer: document.getElementById("view-explorer"),
  },

  // Today Hub
  todayHub: document.getElementById("today-hub"),
  todayGreeting: document.getElementById("today-greeting"),
  todaySubtitle: document.getElementById("today-subtitle"),
  todayDailyBadge: document.getElementById("today-daily-badge"),
  todayHeroDesc: document.getElementById("today-hero-desc"),
  todayPreviewWords: document.getElementById("today-preview-words"),
  btnStartDaily: document.getElementById("btn-start-daily"),
  todayTrickyHint: document.getElementById("today-tricky-hint"),
  todayQuizDesc: document.getElementById("today-quiz-desc"),
  btnTodayQuiz: document.getElementById("btn-today-quiz"),
  todayPackTitle: document.getElementById("today-pack-title"),
  todayPackDesc: document.getElementById("today-pack-desc"),
  btnTodayPack: document.getElementById("btn-today-pack"),
  btnTodayAllPacks: document.getElementById("btn-today-all-packs"),
  headstartLabel: document.getElementById("headstart-label"),
  headstartNumbers: document.getElementById("headstart-numbers"),
  headstartBar: document.getElementById("headstart-bar"),
  headstartLegend: document.getElementById("headstart-legend"),

  // Flashcards
  fcSession: document.getElementById("flashcard-session"),
  btnFcBack: document.getElementById("btn-fc-back"),
  fcDeckTitle: document.getElementById("fc-deck-title"),
  fcCounter: document.getElementById("fc-counter"),
  fcAutoplay: document.getElementById("fc-autoplay"),
  fcProgressFill: document.getElementById("fc-progress-fill"),
  fcStage: document.getElementById("fc-stage"),
  fcCard: document.getElementById("fc-card"),
  fcFreqBadge: document.getElementById("fc-freq-badge"),
  btnFcAudio: document.getElementById("btn-fc-audio"),
  btnFcSlow: document.getElementById("btn-fc-slow"),
  fcTargetWord: document.getElementById("fc-target-word"),
  fcFlipHint: document.getElementById("fc-flip-hint"),
  fcBack: document.getElementById("fc-back"),
  fcBridges: document.getElementById("fc-bridges"),
  fcPatternTip: document.getElementById("fc-pattern-tip"),
  fcRevealRow: document.getElementById("fc-reveal-row"),
  btnFcReveal: document.getElementById("btn-fc-reveal"),
  fcRateRow: document.getElementById("fc-rate-row"),
  btnFcTricky: document.getElementById("btn-fc-tricky"),
  btnFcGotit: document.getElementById("btn-fc-gotit"),
  fcComplete: document.getElementById("fc-complete"),
  fcCompleteTitle: document.getElementById("fc-complete-title"),
  fcCompleteSub: document.getElementById("fc-complete-sub"),
  btnFcToQuiz: document.getElementById("btn-fc-to-quiz"),
  btnFcMore: document.getElementById("btn-fc-more"),
  btnFcDone: document.getElementById("btn-fc-done"),

  // Packs
  packsSubtitle: document.getElementById("packs-subtitle"),
  packsGrid: document.getElementById("packs-grid"),

  // Quiz
  quizCounter: document.getElementById("quiz-counter"),
  quizScore: document.getElementById("quiz-score"),
  quizBest: document.getElementById("quiz-best"),
  quizProgressFill: document.getElementById("quiz-progress-fill"),
  quizStage: document.getElementById("quiz-stage"),
  quizPromptLabel: document.getElementById("quiz-prompt-label"),
  btnQuizAudio: document.getElementById("btn-quiz-audio"),
  btnQuizSlow: document.getElementById("btn-quiz-slow"),
  quizTgtLang: document.getElementById("quiz-tgt-lang"),
  quizTgtWord: document.getElementById("quiz-tgt-word"),
  quizSrcLang: document.getElementById("quiz-src-lang"),
  quizSrcWord: document.getElementById("quiz-src-word"),
  quizFeedback: document.getElementById("quiz-feedback"),
  quizFeedbackVerdict: document.getElementById("quiz-feedback-verdict"),
  quizFeedbackDetail: document.getElementById("quiz-feedback-detail"),
  quizFeedbackSuperpower: document.getElementById("quiz-feedback-superpower"),
  quizChoiceRow: document.getElementById("quiz-choice-row"),
  btnQuizTrue: document.getElementById("btn-quiz-true"),
  btnQuizFalse: document.getElementById("btn-quiz-false"),
  quizNextRow: document.getElementById("quiz-next-row"),
  btnQuizNext: document.getElementById("btn-quiz-next"),
  quizComplete: document.getElementById("quiz-complete"),
  quizCompleteEmoji: document.getElementById("quiz-complete-emoji"),
  quizCompleteTitle: document.getElementById("quiz-complete-title"),
  quizCompleteSub: document.getElementById("quiz-complete-sub"),
  btnQuizReplay: document.getElementById("btn-quiz-replay"),
  btnQuizToToday: document.getElementById("btn-quiz-to-today"),

  // Explorer
  tabCognates: document.getElementById("tab-cognates"),
  tabFF: document.getElementById("tab-ff"),
  tabCountCognates: document.getElementById("tab-count-cognates"),
  tabCountFF: document.getElementById("tab-count-ff"),
  searchInput: document.getElementById("search-input"),
  btnToggleAdvanced: document.getElementById("btn-toggle-advanced"),
  advancedPanel: document.getElementById("advanced-panel"),
  btnExportMenu: document.getElementById("btn-export-menu"),
  exportMenu: document.getElementById("export-menu"),
  btnExportCsv: document.getElementById("btn-export-csv"),
  btnExportAnki: document.getElementById("btn-export-anki"),
  explorerPackBanner: document.getElementById("explorer-pack-banner"),
  explorerPackBannerText: document.getElementById("explorer-pack-banner-text"),
  btnClearPackFilter: document.getElementById("btn-clear-pack-filter"),
  explorerSimpleFilters: document.getElementById("explorer-simple-filters"),
  tierSelect: document.getElementById("tier-select"),
  hideExact: document.getElementById("hide-exact"),
  hideLearned: document.getElementById("hide-learned"),
  simSlider: document.getElementById("sim-slider"),
  simValue: document.getElementById("sim-value"),
  balanceSlider: document.getElementById("balance-slider"),
  balanceLabel: document.getElementById("balance-label"),
  showAdvancedCols: document.getElementById("show-advanced-cols"),
  roiTipWeights: document.getElementById("roi-tip-weights"),
  statusBanner: document.getElementById("status-banner"),
  cognatesPanel: document.getElementById("cognates-panel"),
  ffPanel: document.getElementById("ff-panel"),
  cognatesTbody: document.getElementById("cognates-tbody"),
  ffTbody: document.getElementById("ff-tbody"),
  paginationInfo: document.getElementById("pagination-info"),
  btnPrev: document.getElementById("btn-prev"),
  btnNext: document.getElementById("btn-next"),
};

/* ==================== PERSISTENCE & HELPERS ==================== */
function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore storage errors
  }
  return {
    onboarded: false,
    prefs: { target: "fr", sources: ["es", "en"], dailyGoal: 10 },
    streak: { count: 0, lastDate: null },
    byTarget: {},
  };
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  } catch {
    // Ignore storage errors
  }
}

function getTargetProgress(tgt = state.target) {
  if (!state.progress.byTarget[tgt]) {
    state.progress.byTarget[tgt] = {
      learned: [],
      tricky: [],
      todayDate: todayIso(),
      todayCount: 0,
      quizBest: 0,
    };
  }
  const tp = state.progress.byTarget[tgt];
  if (tp.todayDate !== todayIso()) {
    tp.todayDate = todayIso();
    tp.todayCount = 0;
  }
  return tp;
}

function recordStudyActivity(incrementToday = 0) {
  const today = todayIso();
  const tp = getTargetProgress();
  tp.todayCount += incrementToday;

  const st = state.progress.streak;
  if (st.lastDate !== today) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    st.count = st.lastDate === yesterday ? st.count + 1 : 1;
    st.lastDate = today;
  }
  saveProgress();
  renderHeaderProgress();
}

function markWordLearned(word, isLearned = true) {
  const tp = getTargetProgress();
  const learnedSet = new Set(tp.learned);
  const trickySet = new Set(tp.tricky);
  if (isLearned) {
    learnedSet.add(word);
    trickySet.delete(word);
  } else {
    learnedSet.delete(word);
  }
  tp.learned = [...learnedSet];
  tp.tricky = [...trickySet];
  saveProgress();
  renderHeaderProgress();
}

function markWordTricky(word) {
  const tp = getTargetProgress();
  const trickySet = new Set(tp.tricky);
  const learnedSet = new Set(tp.learned);
  trickySet.add(word);
  learnedSet.delete(word);
  tp.tricky = [...trickySet];
  tp.learned = [...learnedSet];
  saveProgress();
  renderHeaderProgress();
}

function langInfo(code) {
  const fromManifest = state.manifest?.languages?.[code];
  if (fromManifest) {
    return { ...fromManifest, flag: flagSvg(code), flagLg: flagSvg(code, true) };
  }
  return {
    code,
    name: code.toUpperCase(),
    native_name: code.toUpperCase(),
    color: "#64748b",
    flag: flagSvg(code),
    flagLg: flagSvg(code, true),
  };
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function freqLabel(rank) {
  if (rank <= 500) return { text: "Everyday", cls: "everyday" };
  if (rank <= 2000) return { text: "Common", cls: "common" };
  return { text: "Useful", cls: "" };
}

function computeRoi(zipf, formSim, freqWeight) {
  const alpha = freqWeight;
  const beta = 1 - freqWeight;
  const normZipf = Math.min(1, Math.max(0.05, (zipf - 2.5) / (6.5 - 2.5)));
  const simClamped = Math.min(1, Math.max(0, formSim));
  return Math.pow(normZipf, alpha) * Math.pow(simClamped, beta);
}

function highlightSuffix(word, suffix) {
  if (!suffix || !word.toLowerCase().endsWith(suffix.toLowerCase())) {
    return escapeHtml(word);
  }
  const stem = word.slice(0, word.length - suffix.length);
  const tail = word.slice(word.length - suffix.length);
  return `${escapeHtml(stem)}<span class="diff-hl">${escapeHtml(tail)}</span>`;
}

/* ==================== WEB SPEECH API AUDIO ==================== */
function speakWord(word, langCode = state.target, slow = false) {
  if (!("speechSynthesis" in window) || !word) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(word);
    utter.lang = SPEECH_LOCALES[langCode] || langCode;
    utter.rate = slow ? 0.72 : 0.96;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully ignore if browser blocks TTS
  }
}

/* ==================== DATA LOADING & MERGING ==================== */
function availableSourcesForTarget(target) {
  if (!state.manifest) return [];
  return state.manifest.pairs.filter((p) => p.target === target).map((p) => p.source);
}

function availableTargets() {
  if (!state.manifest) return [];
  return [...new Set(state.manifest.pairs.map((p) => p.target))];
}

async function fetchPair(src, tgt) {
  const key = `${src}-${tgt}`;
  if (state.pairCache.has(key)) return state.pairCache.get(key);
  const resp = await fetch(`data/${key}.json`);
  if (!resp.ok) throw new Error(`Could not load data/${key}.json (${resp.status})`);
  const data = await resp.json();
  state.pairCache.set(key, data);
  return data;
}

function mergeDatasets(datasets) {
  const cognateMap = new Map();
  let topN = 0;

  for (const data of datasets) {
    const src = data.meta.source;
    topN = Math.max(topN, data.meta.top_n || 0);

    for (const c of data.cognates) {
      const bridge = {
        lang: src,
        src: c.src,
        form_sim: c.form_sim,
        sem_sim: c.sem_sim,
        exact: c.exact,
        alt_srcs: c.alt_srcs || [],
      };
      const existing = cognateMap.get(c.tgt);
      if (!existing) {
        cognateMap.set(c.tgt, {
          tgt: c.tgt,
          rank: c.rank,
          zipf: c.zipf,
          best: bridge,
          bridges: [bridge],
        });
      } else {
        existing.bridges.push(bridge);
        if (
          bridge.form_sim > existing.best.form_sim ||
          (bridge.form_sim === existing.best.form_sim && bridge.sem_sim > existing.best.sem_sim)
        ) {
          existing.best = bridge;
        }
      }
    }
  }

  for (const entry of cognateMap.values()) {
    entry.bridges.sort((a, b) => b.form_sim - a.form_sim || b.sem_sim - a.sem_sim);
  }

  const falseFriends = [];
  for (const data of datasets) {
    const src = data.meta.source;
    for (const ff of data.false_friends) {
      const cog = cognateMap.get(ff.tgt);
      const trueFriendBridges = cog
        ? cog.bridges.filter((b) => b.lang !== src && b.form_sim >= 0.72)
        : [];
      falseFriends.push({
        ...ff,
        source_lang: src,
        true_friend_bridges: trueFriendBridges,
      });
    }
  }
  falseFriends.sort((a, b) => b.danger - a.danger || a.rank - b.rank);

  state.topN = topN || 5000;
  state.mergedCognates = [...cognateMap.values()];
  state.mergedFalseFriends = falseFriends;
  buildPatternPacks();
}

/* ==================== COGNATE PATTERN PACKS ==================== */
function buildPatternPacks() {
  const packs = [];
  for (const rule of PATTERN_RULES) {
    if (rule.tgt !== state.target) continue;
    if (!state.sources.includes(rule.src)) continue;

    const matched = [];
    for (const item of state.mergedCognates) {
      if (STUDY_NOISE.has(item.tgt)) continue;
      if (!item.tgt.endsWith(rule.tSuf) || item.tgt.length <= rule.tSuf.length + 2) continue;

      const bridge = item.bridges.find(
        (b) =>
          b.lang === rule.src &&
          !b.exact &&
          b.form_sim >= 0.66 &&
          b.src.endsWith(rule.sSuf) &&
          b.src.length > rule.sSuf.length + 2
      );
      if (bridge) {
        matched.push({ item, bridge });
      }
    }

    if (matched.length >= 8) {
      matched.sort((a, b) => a.item.rank - b.item.rank);
      packs.push({
        ...rule,
        words: matched,
      });
    }
  }

  packs.sort((a, b) => b.words.length - a.words.length);
  state.packs = packs;
}

/* ==================== NAVIGATION, SETUP & HEADER ==================== */
function setView(viewName) {
  state.view = viewName;
  for (const [key, section] of Object.entries(el.views)) {
    section.classList.toggle("hidden", key !== viewName);
  }
  document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  if (viewName !== "today" && state.fc.active) {
    state.fc.active = false;
    el.fcSession.classList.add("hidden");
    el.todayHub.classList.remove("hidden");
  }

  if (viewName === "setup") renderSetupView();
  else if (viewName === "today") renderTodayHub();
  else if (viewName === "packs") renderPacksView();
  else if (viewName === "quiz") {
    if (state.quiz.rounds.length === 0) startQuiz();
  } else if (viewName === "explorer") {
    applyFiltersAndSort();
    renderExplorerTable();
  }
}

function renderSetupView() {
  const targets = availableTargets();
  el.setupTargetGrid.innerHTML = "";
  for (const code of targets) {
    const info = langInfo(code);
    const active = code === state.target;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lang-select-card ${active ? "active" : ""}`;
    btn.style.setProperty("--card-color", info.color);
    btn.innerHTML = `
      ${info.flagLg}
      <span class="lang-select-names">
        <span class="lang-select-name">${escapeHtml(info.name)}</span>
        <span class="lang-select-native">${escapeHtml(info.native_name)}</span>
      </span>
      <span class="lang-select-check">✓</span>
    `;
    btn.addEventListener("click", () => {
      state.target = code;
      const avail = availableSourcesForTarget(code);
      state.sources = state.sources.filter((s) => avail.includes(s));
      if (state.sources.length === 0 && avail.length > 0) state.sources = [avail[0]];
      renderSetupView();
      renderLanguageControls();
    });
    el.setupTargetGrid.appendChild(btn);
  }

  const sources = availableSourcesForTarget(state.target);
  el.setupSourceGrid.innerHTML = "";
  for (const code of sources) {
    const info = langInfo(code);
    const active = state.sources.includes(code);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lang-select-card ${active ? "active" : ""}`;
    btn.style.setProperty("--card-color", info.color);
    btn.innerHTML = `
      ${info.flagLg}
      <span class="lang-select-names">
        <span class="lang-select-name">${escapeHtml(info.name)}</span>
        <span class="lang-select-native">${escapeHtml(info.native_name)}</span>
      </span>
      <span class="lang-select-check">✓</span>
    `;
    btn.addEventListener("click", () => {
      if (state.sources.includes(code)) {
        if (state.sources.length === 1) return;
        state.sources = state.sources.filter((s) => s !== code);
      } else {
        state.sources = [...state.sources, code];
      }
      renderSetupView();
      renderLanguageControls();
    });
    el.setupSourceGrid.appendChild(btn);
  }

  el.setupGoalPills.querySelectorAll(".goal-pill").forEach((pill) => {
    pill.classList.toggle("active", Number(pill.dataset.goal) === state.dailyGoal);
  });

  const tgtInfo = langInfo(state.target);
  const srcHtml = state.sources.map((s) => langInfo(s).flag).join(" + ");
  el.setupSummary.innerHTML = `${srcHtml} → ${tgtInfo.flag} <strong>${escapeHtml(tgtInfo.name)}</strong>`;
  el.btnSetupStart.textContent = `Start Learning ${tgtInfo.name} →`;
}

function renderHeaderProgress() {
  const tp = getTargetProgress();
  el.headerStreak.textContent = `🔥 ${state.progress.streak.count}d`;
  el.headerLearned.textContent = `✓ ${tp.learned.length} learned`;
}

function renderLanguageControls() {
  const tgtInfo = langInfo(state.target);
  const srcFlags = state.sources.map((s) => langInfo(s).flag).join(" + ") || "None";
  el.langPillText.innerHTML = `${srcFlags} <span>→</span> ${tgtInfo.flag}`;

  const targets = availableTargets();
  el.targetSelect.innerHTML = targets
    .map((code) => {
      const info = langInfo(code);
      return `<option value="${escapeHtml(code)}" ${code === state.target ? "selected" : ""}>${escapeHtml(info.name)} (${escapeHtml(info.native_name)})</option>`;
    })
    .join("");

  const sources = availableSourcesForTarget(state.target);
  el.sourceChips.innerHTML = "";
  for (const code of sources) {
    const info = langInfo(code);
    const active = state.sources.includes(code);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `lang-chip ${active ? "active" : ""}`;
    btn.style.setProperty("--chip-color", info.color);
    btn.innerHTML = `${info.flag}${escapeHtml(info.name)}`;
    btn.addEventListener("click", () => toggleSource(code));
    el.sourceChips.appendChild(btn);
  }

  const tgtBadge = `${tgtInfo.flag} ${state.target.toUpperCase()}`;
  const fmtSrc = (codes) => codes.map((c) => langInfo(c).flag).join("+");
  const presets = [];
  if (sources.includes("es")) presets.push({ html: `${fmtSrc(["es"])} → ${tgtBadge}`, sources: ["es"] });
  if (sources.includes("en")) presets.push({ html: `${fmtSrc(["en"])} → ${tgtBadge}`, sources: ["en"] });
  if (sources.includes("es") && sources.includes("en")) {
    presets.push({ html: `${fmtSrc(["es", "en"])} → ${tgtBadge}`, sources: ["es", "en"] });
  }
  if (["es", "en", "it", "pt"].every((s) => sources.includes(s))) {
    presets.push({ html: `${fmtSrc(["es", "en", "it", "pt"])} → ${tgtBadge}`, sources: ["es", "en", "it", "pt"] });
  }
  if (sources.length >= 4) {
    presets.push({ html: `🌐 All ${sources.length} → ${tgtBadge}`, sources: [...sources] });
  }

  el.presetButtons.innerHTML = "";
  const activeKey = [...state.sources].sort().join(",");
  for (const preset of presets) {
    const presetKey = [...preset.sources].sort().join(",");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-btn ${activeKey === presetKey ? "active" : ""}`;
    btn.innerHTML = preset.html;
    btn.addEventListener("click", () => {
      state.sources = [...preset.sources];
      saveLanguagePrefs();
      reloadData();
    });
    el.presetButtons.appendChild(btn);
  }
}

function saveLanguagePrefs() {
  state.progress.prefs = {
    target: state.target,
    sources: [...state.sources],
    dailyGoal: state.dailyGoal,
  };
  saveProgress();
}

function toggleSource(code) {
  if (state.sources.includes(code)) {
    if (state.sources.length === 1) return;
    state.sources = state.sources.filter((s) => s !== code);
  } else {
    state.sources = [...state.sources, code];
  }
  saveLanguagePrefs();
  reloadData();
}

/* ==================== TODAY HUB & DAILY ENGINE ==================== */
function pickDailyDeck(count = state.dailyGoal) {
  const tp = getTargetProgress();
  const learnedSet = new Set(tp.learned);
  const trickySet = new Set(tp.tricky);

  const candidates = state.mergedCognates
    .filter(
      (item) =>
        !STUDY_NOISE.has(item.tgt) &&
        !learnedSet.has(item.tgt) &&
        !item.best.exact &&
        item.best.form_sim >= 0.70
    )
    .map((item) => ({
      ...item,
      roi: computeRoi(item.zipf, item.best.form_sim, 0.55),
      isTricky: trickySet.has(item.tgt),
    }));

  candidates.sort((a, b) => {
    if (a.isTricky !== b.isTricky) return a.isTricky ? -1 : 1;
    return b.roi - a.roi || a.rank - b.rank;
  });

  return candidates.slice(0, count);
}

function renderTodayHub() {
  const tgtInfo = langInfo(state.target);
  const tp = getTargetProgress();
  const goal = state.dailyGoal || 10;
  const deck = pickDailyDeck(goal);

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  el.todayGreeting.textContent = `${greet}! Ready for 2 minutes of ${tgtInfo.name}?`;
  el.todaySubtitle.innerHTML = `Unlocking ${tgtInfo.flag} ${escapeHtml(tgtInfo.name)} using ${state.sources.map((s) => `${langInfo(s).flag} ${escapeHtml(langInfo(s).name)}`).join(" + ")}.`;

  el.todayDailyBadge.textContent = `${Math.min(tp.todayCount, goal)} / ${goal} today`;
  el.btnStartDaily.textContent = tp.todayCount >= goal ? `▶ Practice ${goal} More Words` : `▶ Start Today's ${goal}`;

  el.todayPreviewWords.innerHTML =
    deck.length > 0
      ? deck
          .slice(0, 5)
          .map((d) => `<span class="preview-chip">${escapeHtml(d.tgt)}</span>`)
          .join("") +
        (deck.length > 5 ? `<span class="preview-chip preview-chip-more">+${deck.length - 5} more</span>` : "")
      : `<span class="muted">You've mastered all top near-cognates for these languages!</span>`;

  el.todayTrickyHint.textContent =
    tp.tricky.length > 0 ? `Includes ${Math.min(tp.tricky.length, goal)} tricky word(s) to review.` : "";

  el.todayQuizDesc.textContent = `10 fast rounds mixing real cognates and ${state.mergedFalseFriends.length} high-confidence ${tgtInfo.name} traps.`;

  if (state.packs.length > 0) {
    const dayIdx = new Date().getDate() % state.packs.length;
    const pack = state.packs[dayIdx];
    const sInfo = langInfo(pack.src);
    el.todayPackTitle.innerHTML = `${sInfo.flag} ${escapeHtml(pack.label)} ${tgtInfo.flag}`;
    const ex = pack.words[0];
    el.todayPackDesc.innerHTML = `Unlocks <strong>${pack.words.length}</strong> ${escapeHtml(tgtInfo.name)} words — e.g., ${highlightSuffix(ex.bridge.src, pack.sSuf)} → ${highlightSuffix(ex.item.tgt, pack.tSuf)}.`;
    el.btnTodayPack.disabled = false;
    el.btnTodayPack.onclick = () => startPackFlashcards(pack);
  } else {
    el.todayPackTitle.textContent = "Browse Pattern Packs";
    el.todayPackDesc.textContent = "Discover recurring spelling shortcuts across your languages.";
    el.btnTodayPack.disabled = true;
  }

  const unlocked = state.mergedCognates.filter((c) => c.best.form_sim >= 0.70);
  const pct = state.topN > 0 ? ((100 * unlocked.length) / state.topN).toFixed(1) : "0.0";
  el.headstartLabel.innerHTML = `Your ${tgtInfo.flag} ${escapeHtml(tgtInfo.name)} Head Start`;
  el.headstartNumbers.textContent = `${unlocked.length.toLocaleString()} / ${state.topN.toLocaleString()} words (${pct}%) · ${tp.learned.length} mastered`;

  const counts = new Map(state.sources.map((s) => [s, 0]));
  for (const item of unlocked) {
    counts.set(item.best.lang, (counts.get(item.best.lang) || 0) + 1);
  }
  el.headstartBar.innerHTML = "";
  el.headstartLegend.innerHTML = "";
  for (const s of state.sources) {
    const count = counts.get(s) || 0;
    const share = unlocked.length > 0 ? (100 * count) / unlocked.length : 0;
    const info = langInfo(s);

    const seg = document.createElement("div");
    seg.className = "stacked-segment";
    seg.style.width = `${share}%`;
    seg.style.background = info.color;
    el.headstartBar.appendChild(seg);

    const leg = document.createElement("span");
    leg.className = "legend-item";
    leg.innerHTML = `<span class="legend-dot" style="background:${info.color}"></span>${info.flag} <strong>${info.code.toUpperCase()}</strong> ${count.toLocaleString()} (${share.toFixed(0)}%)`;
    el.headstartLegend.appendChild(leg);
  }
}

/* ==================== FLASHCARD ENGINE ==================== */
function startFlashcardSession(deck, title = "Daily 10", patternHint = null) {
  if (!deck || deck.length === 0) return;
  setView("today");
  state.fc = {
    active: true,
    title,
    deck,
    index: 0,
    flipped: false,
    gotItCount: 0,
    autoplay: el.fcAutoplay.checked,
    patternHint,
  };
  el.todayHub.classList.add("hidden");
  el.fcSession.classList.remove("hidden");
  el.fcStage.classList.remove("hidden");
  el.fcComplete.classList.add("hidden");
  renderFlashcard();
}

function startPackFlashcards(pack) {
  const tp = getTargetProgress();
  const learnedSet = new Set(tp.learned);
  const unseen = pack.words.filter((w) => !learnedSet.has(w.item.tgt)).map((w) => w.item);
  const pool = unseen.length > 0 ? unseen : pack.words.map((w) => w.item);
  const sInfo = langInfo(pack.src);
  startFlashcardSession(
    pool.slice(0, 10),
    `Pack: ${sInfo.flag} ${pack.label}`,
    pack
  );
}

function renderFlashcard() {
  const { deck, index, flipped, title, patternHint } = state.fc;
  if (index >= deck.length) {
    showFlashcardComplete();
    return;
  }

  const card = deck[index];
  const tgtInfo = langInfo(state.target);
  el.fcDeckTitle.innerHTML = title;
  el.fcCounter.textContent = `${index + 1} / ${deck.length}`;
  el.fcProgressFill.style.width = `${Math.round(((index + 1) / deck.length) * 100)}%`;

  const freq = freqLabel(card.rank);
  const audioWrap = el.btnFcAudio.parentElement;

  if (patternHint) {
    // Pattern Pack mode: show the word in the KNOWN language first so the learner
    // actively applies the pattern rule to guess the target-language word!
    const srcInfo = langInfo(patternHint.src);
    const matchingBridge =
      card.bridges.find((b) => b.lang === patternHint.src) || card.best;

    el.fcFreqBadge.innerHTML = `${srcInfo.flag} ${escapeHtml(srcInfo.name)} · ${freq.text}`;
    el.fcFreqBadge.className = `freq-tag ${freq.cls}`;

    // Hide target-language audio until the answer is revealed (no spoilers!)
    if (audioWrap) audioWrap.classList.toggle("hidden", !flipped);

    el.fcTargetWord.innerHTML = highlightSuffix(matchingBridge.src, patternHint.sSuf);
    el.fcFlipHint.innerHTML = `How would you say this in ${tgtInfo.flag} ${escapeHtml(tgtInfo.name)}? (Tap or Space)`;
  } else {
    // Daily 10 mode: show target-language word first for recognition
    el.fcFreqBadge.textContent = `${freq.text} · #${card.rank}`;
    el.fcFreqBadge.className = `freq-tag ${freq.cls}`;
    if (audioWrap) audioWrap.classList.remove("hidden");

    el.fcTargetWord.innerHTML = escapeHtml(card.tgt);
    el.fcFlipHint.textContent = "Tap card or press Space to reveal";
  }

  el.fcFlipHint.classList.toggle("hidden", flipped);
  el.fcBack.classList.toggle("hidden", !flipped);
  el.fcRevealRow.classList.toggle("hidden", flipped);
  el.fcRateRow.classList.toggle("hidden", !flipped);

  if (flipped) {
    if (patternHint) {
      const srcInfo = langInfo(patternHint.src);
      el.fcBridges.innerHTML = `
        <div class="fc-pattern-answer">
          <span class="fc-answer-lang">${tgtInfo.flag} ${escapeHtml(tgtInfo.name)}</span>
          <span class="fc-answer-word">${highlightSuffix(card.tgt, patternHint.tSuf)}</span>
        </div>`;
      el.fcPatternTip.innerHTML = `💡 Pattern rule: ${srcInfo.flag} ${escapeHtml(patternHint.label)} ${tgtInfo.flag}`;
      el.fcPatternTip.classList.remove("hidden");
    } else {
      el.fcBridges.innerHTML = card.bridges
        .map((b, idx) => {
          const info = langInfo(b.lang);
          const cls = idx === 0 ? "bridge-pill primary" : "bridge-pill";
          return `<span class="${cls}" style="--lang-color:${info.color}">
            ${info.flag}
            <span class="lang-code">${escapeHtml(b.lang)}</span>
            <span>${escapeHtml(b.src)}</span>
          </span>`;
        })
        .join("");
      el.fcPatternTip.classList.add("hidden");
    }
  }
}

function flipFlashcard() {
  if (!state.fc.active || state.fc.flipped) return;
  state.fc.flipped = true;
  renderFlashcard();
  if (el.fcAutoplay.checked) {
    const card = state.fc.deck[state.fc.index];
    if (card) speakWord(card.tgt, state.target, false);
  }
}

function rateFlashcard(gotIt) {
  if (!state.fc.active) return;
  const card = state.fc.deck[state.fc.index];
  if (!card) return;

  if (gotIt) {
    state.fc.gotItCount += 1;
    markWordLearned(card.tgt, true);
  } else {
    markWordTricky(card.tgt);
  }
  recordStudyActivity(1);

  state.fc.index += 1;
  state.fc.flipped = false;
  renderFlashcard();
}

function showFlashcardComplete() {
  el.fcStage.classList.add("hidden");
  el.fcComplete.classList.remove("hidden");
  el.fcCompleteTitle.textContent = `${state.fc.deck.length} / ${state.fc.deck.length} Done!`;
  el.fcCompleteSub.textContent = `You marked ${state.fc.gotItCount} as learned · 🔥 ${state.progress.streak.count}-day streak.`;
}

/* ==================== PACKS VIEW ==================== */
function renderPacksView() {
  const tgtInfo = langInfo(state.target);
  const tp = getTargetProgress();
  const learnedSet = new Set(tp.learned);

  el.packsSubtitle.innerHTML = `Learn 1 spelling rule → unlock dozens of ${tgtInfo.flag} ${escapeHtml(tgtInfo.name)} words at once.`;

  if (state.packs.length === 0) {
    el.packsGrid.innerHTML = `<div class="card status-banner">No suffix pattern packs detected for this language combination yet—try selecting Spanish, English, Italian, Portuguese, or German as a source language!</div>`;
    return;
  }

  el.packsGrid.innerHTML = "";
  for (const pack of state.packs) {
    const sInfo = langInfo(pack.src);
    const learnedInPack = pack.words.filter((w) => learnedSet.has(w.item.tgt)).length;
    const examples = pack.words.slice(0, 3);

    const card = document.createElement("div");
    card.className = "card pack-card";
    card.innerHTML = `
      <div>
        <div class="pack-header">
          <span class="pack-rule">${sInfo.flag} ${escapeHtml(pack.label)} ${tgtInfo.flag}</span>
          <span class="pack-count">${pack.words.length} words</span>
        </div>
        <div class="pack-meta">${learnedInPack} / ${pack.words.length} learned</div>
        <div class="pack-examples">
          ${examples
            .map(
              (ex) => `<div class="pack-ex-row">
                <span>${highlightSuffix(ex.bridge.src, pack.sSuf)}</span>
                <span class="muted">→</span>
                <span><strong>${highlightSuffix(ex.item.tgt, pack.tSuf)}</strong></span>
              </div>`
            )
            .join("")}
        </div>
      </div>
      <div class="pack-actions">
        <button type="button" class="btn btn-primary btn-sm btn-pack-practice">▶ Practice 10</button>
        <button type="button" class="btn btn-secondary btn-sm btn-pack-browse">Browse all</button>
      </div>
    `;

    card.querySelector(".btn-pack-practice").addEventListener("click", () => startPackFlashcards(pack));
    card.querySelector(".btn-pack-browse").addEventListener("click", () => {
      state.activePackFilter = {
        id: pack.id,
        title: `${sInfo.flag} ${pack.label} ${tgtInfo.flag} (${pack.words.length} words)`,
        words: new Set(pack.words.map((w) => w.item.tgt)),
      };
      state.explorerTab = "cognates";
      setView("explorer");
    });

    el.packsGrid.appendChild(card);
  }
}

/* ==================== QUIZ: TRUE OR FALSE FRIEND ==================== */
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startQuiz() {
  const falsePool = shuffle(
    state.mergedFalseFriends.filter((ff) => !STUDY_NOISE.has(ff.tgt)).slice(0, 60)
  ).slice(0, 5);

  const truePool = shuffle(
    state.mergedCognates
      .filter(
        (c) =>
          !STUDY_NOISE.has(c.tgt) &&
          !c.best.exact &&
          c.best.form_sim >= 0.72 &&
          c.rank <= 2500
      )
      .slice(0, 120)
  ).slice(0, 5);

  const rounds = shuffle([
    ...falsePool.map((ff) => ({
      isTrueFriend: false,
      tgt: ff.tgt,
      src: ff.lookalike_src,
      srcLang: ff.source_lang,
      actualMeaning: ff.actual_src.join(", "),
      lookalikeMeaning: (ff.lookalike_tgt || []).join(", "),
      superpower: ff.true_friend_bridges?.[0] || null,
    })),
    ...truePool.map((c) => ({
      isTrueFriend: true,
      tgt: c.tgt,
      src: c.best.src,
      srcLang: c.best.lang,
      actualMeaning: c.bridges.map((b) => `${langInfo(b.lang).flag} ${b.src}`).join(" · "),
      lookalikeMeaning: "",
      superpower: null,
    })),
  ]);

  state.quiz = {
    rounds,
    index: 0,
    score: 0,
    answered: false,
  };

  el.quizStage.classList.remove("hidden");
  el.quizComplete.classList.add("hidden");
  renderQuizRound();
}

function renderQuizRound() {
  const { rounds, index, score } = state.quiz;
  const tp = getTargetProgress();
  el.quizScore.textContent = String(score);
  el.quizBest.textContent = String(tp.quizBest || 0);

  if (rounds.length === 0) {
    el.quizTgtWord.textContent = "—";
    el.quizSrcWord.textContent = "—";
    return;
  }

  if (index >= rounds.length) {
    showQuizComplete();
    return;
  }

  const r = rounds[index];
  const tgtInfo = langInfo(state.target);
  const srcInfo = langInfo(r.srcLang);

  el.quizCounter.textContent = `Round ${index + 1} / ${rounds.length}`;
  el.quizProgressFill.style.width = `${Math.round(((index + 1) / rounds.length) * 100)}%`;
  el.quizPromptLabel.textContent = `Does this ${tgtInfo.name} word mean what it looks like in ${srcInfo.name}?`;

  el.quizTgtLang.innerHTML = `${tgtInfo.flag} ${escapeHtml(tgtInfo.name)}`;
  el.quizTgtWord.textContent = r.tgt;
  el.quizSrcLang.innerHTML = `${srcInfo.flag} ${escapeHtml(srcInfo.name)}`;
  el.quizSrcWord.textContent = r.src;

  el.quizFeedback.classList.add("hidden");
  el.quizChoiceRow.classList.remove("hidden");
  el.quizNextRow.classList.add("hidden");
}

function answerQuiz(userGuessedTrue) {
  if (state.quiz.answered) return;
  const r = state.quiz.rounds[state.quiz.index];
  if (!r) return;

  state.quiz.answered = true;
  const isCorrect = userGuessedTrue === r.isTrueFriend;
  if (isCorrect) state.quiz.score += 1;

  const tgtInfo = langInfo(state.target);
  const srcInfo = langInfo(r.srcLang);

  el.quizScore.textContent = String(state.quiz.score);
  el.quizFeedback.className = `quiz-feedback ${isCorrect ? "correct" : "wrong"}`;
  el.quizFeedback.classList.remove("hidden");

  if (r.isTrueFriend) {
    el.quizFeedbackVerdict.textContent = isCorrect
      ? "✅ Spot on! It's a True Friend."
      : "❌ Actually, it's a True Friend!";
    el.quizFeedbackDetail.innerHTML = `
      <div class="meaning-pair">
        <div class="meaning-line">${tgtInfo.flag} <strong>${escapeHtml(r.tgt)}</strong> ↔ ${srcInfo.flag} <strong>${escapeHtml(r.src)}</strong></div>
        <div class="meaning-sub">Known bridges: ${r.actualMeaning}</div>
      </div>`;
    el.quizFeedbackSuperpower.classList.add("hidden");
  } else {
    el.quizFeedbackVerdict.textContent = isCorrect
      ? "✅ Nice catch! It's a False Friend."
      : "⚠️ Watch out — it's a False Friend!";
    const reverseLine = r.lookalikeMeaning
      ? `<div class="meaning-line">${srcInfo.flag} <strong>${escapeHtml(r.src)}</strong> → ${tgtInfo.flag} <strong>${escapeHtml(r.lookalikeMeaning)}</strong></div>`
      : "";
    el.quizFeedbackDetail.innerHTML = `
      <div class="meaning-pair">
        <div class="meaning-line">${tgtInfo.flag} <strong>${escapeHtml(r.tgt)}</strong> → ${srcInfo.flag} <strong>${escapeHtml(r.actualMeaning)}</strong></div>
        ${reverseLine}
      </div>`;

    if (r.superpower) {
      const spInfo = langInfo(r.superpower.lang);
      el.quizFeedbackSuperpower.innerHTML = `⚡ ${spInfo.flag} ${escapeHtml(spInfo.name)} saves you here! True friend: "${escapeHtml(r.superpower.src)}"`;
      el.quizFeedbackSuperpower.classList.remove("hidden");
    } else {
      el.quizFeedbackSuperpower.classList.add("hidden");
    }
  }

  el.quizChoiceRow.classList.add("hidden");
  el.quizNextRow.classList.remove("hidden");
  speakWord(r.tgt, state.target, false);
}

function nextQuizRound() {
  state.quiz.index += 1;
  state.quiz.answered = false;
  renderQuizRound();
}

function showQuizComplete() {
  const { score, rounds } = state.quiz;
  const tp = getTargetProgress();
  if (score > (tp.quizBest || 0)) {
    tp.quizBest = score;
  }
  recordStudyActivity(0);

  el.quizStage.classList.add("hidden");
  el.quizComplete.classList.remove("hidden");
  el.quizCompleteEmoji.textContent = score >= 8 ? "🏆" : score >= 5 ? "👏" : "💪";
  el.quizCompleteTitle.textContent = `You scored ${score} / ${rounds.length}!`;
  el.quizCompleteSub.textContent = `Personal best: ${tp.quizBest} / ${rounds.length} · 🔥 ${state.progress.streak.count}-day streak.`;
}

/* ==================== EXPLORER VIEW ==================== */
function sortCognatesList(list) {
  const { key, dir } = state.sortCognates;
  const mult = dir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    let cmp = 0;
    if (key === "rank") cmp = a.rank - b.rank;
    else if (key === "tgt") cmp = a.tgt.localeCompare(b.tgt);
    else if (key === "src") cmp = a.best.src.localeCompare(b.best.src);
    else if (key === "form_sim") cmp = a.best.form_sim - b.best.form_sim;
    else if (key === "sem_sim") cmp = a.best.sem_sim - b.best.sem_sim;
    else cmp = a.roi - b.roi;
    return cmp !== 0 ? cmp * mult : a.rank - b.rank;
  });
}

function sortFalseFriendsList(list) {
  const { key, dir } = state.sortFF;
  const mult = dir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    let cmp = 0;
    if (key === "rank") cmp = a.rank - b.rank;
    else if (key === "tgt") cmp = a.tgt.localeCompare(b.tgt);
    else if (key === "lookalike_src") cmp = a.lookalike_src.localeCompare(b.lookalike_src);
    else if (key === "actual_src") cmp = (a.actual_src[0] || "").localeCompare(b.actual_src[0] || "");
    else if (key === "form_sim") cmp = a.form_sim - b.form_sim;
    else {
      const tfDiff = (a.true_friend_bridges.length > 0 ? 1 : 0) - (b.true_friend_bridges.length > 0 ? 1 : 0);
      cmp = tfDiff !== 0 ? tfDiff : a.danger - b.danger;
    }
    return cmp !== 0 ? cmp * mult : a.rank - b.rank;
  });
}

function updateSortIndicators() {
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    const table = btn.dataset.table;
    const key = btn.dataset.sort;
    const activeSort = table === "cognates" ? state.sortCognates : state.sortFF;
    const isActive = activeSort.key === key;
    btn.classList.toggle("active", isActive);
    const arrow = btn.querySelector(".sort-arrow");
    if (arrow) arrow.textContent = isActive ? (activeSort.dir === "asc" ? "▲" : "▼") : "⇅";
  });
}

function applyFiltersAndSort() {
  const q = state.search.trim().toLowerCase();
  const learnedSet = new Set(getTargetProgress().learned);

  const cognates = [];
  for (const item of state.mergedCognates) {
    if (item.rank > state.tier) continue;
    if (item.best.form_sim < state.minSim) continue;
    if (state.hideExact && item.best.exact) continue;
    if (state.hideLearned && learnedSet.has(item.tgt)) continue;
    if (state.activePackFilter && !state.activePackFilter.words.has(item.tgt)) continue;

    if (q) {
      const inTgt = item.tgt.toLowerCase().includes(q);
      const inSrc = item.bridges.some((b) => b.src.toLowerCase().includes(q));
      if (!inTgt && !inSrc) continue;
    }

    const roi = computeRoi(item.zipf, item.best.form_sim, state.freqWeight);
    cognates.push({ ...item, roi });
  }
  sortCognatesList(cognates);
  state.filteredCognates = cognates;

  const ffs = state.mergedFalseFriends.filter((ff) => {
    if (!q) return true;
    return (
      ff.tgt.toLowerCase().includes(q) ||
      ff.lookalike_src.toLowerCase().includes(q) ||
      ff.actual_src.some((w) => w.toLowerCase().includes(q))
    );
  });
  sortFalseFriendsList(ffs);
  state.filteredFalseFriends = ffs;
  state.page = 1;
  updateSortIndicators();
}

function renderExplorerTable() {
  const isCog = state.explorerTab === "cognates";
  el.tabCognates.classList.toggle("active", isCog);
  el.tabFF.classList.toggle("active", !isCog);
  el.cognatesPanel.classList.toggle("hidden", !isCog);
  el.ffPanel.classList.toggle("hidden", isCog);
  el.explorerSimpleFilters.classList.toggle("hidden", !isCog);

  el.tabCountCognates.textContent = state.filteredCognates.length.toLocaleString();
  el.tabCountFF.textContent = state.filteredFalseFriends.length.toLocaleString();

  // Pack filter banner
  if (state.activePackFilter && isCog) {
    el.explorerPackBannerText.innerHTML = `Filtered by pattern pack: ${state.activePackFilter.title}`;
    el.explorerPackBanner.classList.remove("hidden");
  } else {
    el.explorerPackBanner.classList.add("hidden");
  }

  // Toggle advanced columns visibility
  document.querySelectorAll(".adv-col").forEach((col) => {
    col.classList.toggle("hidden", !state.showAdvancedCols);
  });

  const list = isCog ? state.filteredCognates : state.filteredFalseFriends;
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, totalPages);
  const start = (state.page - 1) * PAGE_SIZE;
  const slice = list.slice(start, start + PAGE_SIZE);

  if (list.length === 0) {
    el.statusBanner.textContent = "No words match your current filters.";
    el.statusBanner.classList.remove("hidden");
  } else {
    el.statusBanner.classList.add("hidden");
  }

  const learnedSet = new Set(getTargetProgress().learned);

  if (isCog) {
    el.cognatesTbody.innerHTML = slice
      .map((item) => {
        const freq = freqLabel(item.rank);
        const isLearned = learnedSet.has(item.tgt);
        const bridgesHtml = item.bridges
          .map((b, idx) => {
            const info = langInfo(b.lang);
            const cls = idx === 0 ? "bridge-pill primary" : "bridge-pill";
            return `<span class="${cls}" style="--lang-color:${info.color}" title="${escapeHtml(info.name)} • form ${Math.round(b.form_sim * 100)}%">
              <span class="flag-icon">${info.flag}</span>
              <span class="lang-code">${escapeHtml(b.lang)}</span>
              <span>${escapeHtml(b.src)}</span>
            </span>`;
          })
          .join("");

        const exactTag = item.best.exact ? `<span class="exact-tag">Exact</span>` : "";
        const simPct = Math.round(item.best.form_sim * 100);
        const semPct = Math.round(item.best.sem_sim * 100);
        const advCls = state.showAdvancedCols ? "adv-col" : "adv-col hidden";

        return `<tr>
          <td><span class="freq-tag ${freq.cls}" title="Rank #${item.rank} · Zipf ${item.zipf}">${freq.text}</span></td>
          <td>
            <button type="button" class="audio-btn audio-btn-mini" data-speak="${escapeHtml(item.tgt)}" title="Listen">🔊</button>
            <span class="target-word">${escapeHtml(item.tgt)}</span>${exactTag}
          </td>
          <td><div class="bridge-list">${bridgesHtml}</div></td>
          <td>
            <div class="sim-cell">
              <div class="sim-bar"><div class="sim-fill" style="width:${simPct}%"></div></div>
              <span class="mono">${simPct}%</span>
            </div>
          </td>
          <td class="mono muted ${advCls}">${semPct}%</td>
          <td class="mono ${advCls}"><strong>${item.roi.toFixed(2)}</strong></td>
          <td>
            <button type="button" class="learned-toggle ${isLearned ? "is-learned" : ""}" data-toggle-learned="${escapeHtml(item.tgt)}" title="${isLearned ? "Marked learned" : "Mark as learned"}">
              ${isLearned ? "✓" : "○"}
            </button>
          </td>
        </tr>`;
      })
      .join("");
  } else {
    el.ffTbody.innerHTML = slice
      .map((ff) => {
        const freq = freqLabel(ff.rank);
        const info = langInfo(ff.source_lang);
        const simPct = Math.round(ff.form_sim * 100);
        const noteHtml =
          ff.true_friend_bridges.length > 0
            ? ff.true_friend_bridges
                .map((b) => {
                  const bInfo = langInfo(b.lang);
                  return `<span class="true-friend-note">⚡ ${bInfo.flag} saves you: ${escapeHtml(b.src)}</span>`;
                })
                .join(" ")
            : `<span class="muted">Different meaning</span>`;

        return `<tr>
          <td><span class="freq-tag ${freq.cls}" title="Rank #${ff.rank}">${freq.text}</span></td>
          <td>
            <button type="button" class="audio-btn audio-btn-mini" data-speak="${escapeHtml(ff.tgt)}" title="Listen">🔊</button>
            <span class="target-word">${escapeHtml(ff.tgt)}</span>
          </td>
          <td>
            <span class="bridge-pill primary" style="--lang-color:${info.color}">
              <span class="flag-icon">${info.flag}</span>
              <span class="lang-code">${escapeHtml(ff.source_lang)}</span>
              <span>${escapeHtml(ff.lookalike_src)}</span>
            </span>
          </td>
          <td>${escapeHtml(ff.actual_src.join(", "))}</td>
          <td>
            <div class="sim-cell">
              <div class="sim-bar"><div class="sim-fill warn" style="width:${simPct}%"></div></div>
              <span class="mono">${simPct}%</span>
            </div>
          </td>
          <td>${noteHtml}</td>
        </tr>`;
      })
      .join("");
  }

  el.paginationInfo.textContent =
    list.length > 0
      ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, list.length)} of ${list.length.toLocaleString()} (Page ${state.page} of ${totalPages})`
      : "0 results";
  el.btnPrev.disabled = state.page <= 1;
  el.btnNext.disabled = state.page >= totalPages;
}

/* ==================== EXPORTS ==================== */
function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

function exportCsv() {
  const srcTag = state.sources.join("_") || "none";
  if (state.explorerTab === "cognates") {
    const header = ["rank", "target_word", "best_source_lang", "best_source_word", "all_bridges", "form_sim", "sem_sim", "zipf", "roi"];
    const rows = state.filteredCognates.map((item) => [
      item.rank, item.tgt, item.best.lang, item.best.src,
      item.bridges.map((b) => `${b.lang}:${b.src}`).join(" | "),
      item.best.form_sim, item.best.sem_sim, item.zipf, item.roi.toFixed(4),
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    downloadFile(`vocabup_${srcTag}_to_${state.target}_cognates.csv`, csv, "text/csv;charset=utf-8");
  } else {
    const header = ["rank", "target_word", "trap_lang", "lookalike_word", "actual_meaning", "form_sim", "sem_sim"];
    const rows = state.filteredFalseFriends.map((ff) => [
      ff.rank, ff.tgt, ff.source_lang, ff.lookalike_src,
      ff.actual_src.join("; "), ff.form_sim, ff.sem_sim,
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    downloadFile(`vocabup_${srcTag}_to_${state.target}_false_friends.csv`, csv, "text/csv;charset=utf-8");
  }
}

function exportAnkiTsv() {
  const srcTag = state.sources.join("_") || "none";
  if (state.explorerTab === "cognates") {
    const lines = state.filteredCognates.map((item) => {
      const bridges = item.bridges.map((b) => `[${b.lang.toUpperCase()}] ${b.src}`).join(" · ");
      return `${item.tgt}\t${bridges} (Rank #${item.rank})\tvocabup cognate ${state.target}`;
    });
    downloadFile(`vocabup_${srcTag}_to_${state.target}_anki.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
  } else {
    const lines = state.filteredFalseFriends.map((ff) => {
      return `${ff.tgt} (⚠️ False friend with [${ff.source_lang.toUpperCase()}] ${ff.lookalike_src})\tActually means: ${ff.actual_src.join(", ")}\tvocabup false_friend ${state.target}`;
    });
    downloadFile(`vocabup_${srcTag}_to_${state.target}_false_friends_anki.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
  }
}

/* ==================== RELOAD & EVENTS ==================== */
async function reloadData() {
  renderLanguageControls();
  renderHeaderProgress();
  state.activePackFilter = null;
  state.quiz.rounds = [];

  if (state.sources.length === 0) return;

  el.globalStatus.textContent = "Loading vocabulary datasets...";
  el.globalStatus.classList.remove("hidden");

  try {
    const datasets = await Promise.all(state.sources.map((s) => fetchPair(s, state.target)));
    mergeDatasets(datasets);
    applyFiltersAndSort();
    el.globalStatus.classList.add("hidden");

    if (state.view === "today") {
      state.fc.active = false;
      el.fcSession.classList.add("hidden");
      el.todayHub.classList.remove("hidden");
      renderTodayHub();
    } else if (state.view === "packs") {
      renderPacksView();
    } else if (state.view === "quiz") {
      startQuiz();
    } else {
      renderExplorerTable();
    }
  } catch (err) {
    el.globalStatus.textContent = `Error loading data: ${err.message}`;
    el.globalStatus.classList.remove("hidden");
  }
}

function updateBalanceLabel() {
  const f = Math.round(state.freqWeight * 100);
  const s = 100 - f;
  if (f === 50) el.balanceLabel.textContent = "Balanced (50/50)";
  else if (f > 50) el.balanceLabel.textContent = `Frequency (${f}/${s})`;
  else el.balanceLabel.textContent = `Similarity (${s}/${f})`;
  if (el.roiTipWeights) {
    el.roiTipWeights.textContent = `Current: ${f}% Frequency (α=${state.freqWeight.toFixed(1)}) · ${s}% Similarity`;
  }
}

function wireEvents() {
  // Primary Navigation
  document.querySelectorAll(".nav-item, .mobile-nav-item").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.dataset.view));
  });
  el.brandHome.addEventListener("click", (e) => {
    e.preventDefault();
    setView("setup");
  });

  // Setup Landing Page controls
  el.btnOpenSetup.addEventListener("click", () => {
    el.langPopover.classList.add("hidden");
    el.langPillBtn.setAttribute("aria-expanded", "false");
    setView("setup");
  });

  el.setupGoalPills.querySelectorAll(".goal-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      state.dailyGoal = Number(pill.dataset.goal) || 10;
      renderSetupView();
    });
  });

  el.btnSetupStart.addEventListener("click", async () => {
    state.progress.onboarded = true;
    saveLanguagePrefs();
    setView("today");
    await reloadData();
  });

  // Compact Language Popover
  el.langPillBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = el.langPopover.classList.toggle("hidden");
    el.langPillBtn.setAttribute("aria-expanded", String(!isHidden));
  });
  el.langPopover.addEventListener("click", (e) => e.stopPropagation());

  el.targetSelect.addEventListener("change", () => {
    state.target = el.targetSelect.value;
    const avail = availableSourcesForTarget(state.target);
    state.sources = state.sources.filter((s) => avail.includes(s));
    if (state.sources.length === 0 && avail.length > 0) state.sources = [avail[0]];
    saveLanguagePrefs();
    reloadData();
  });

  // Close popovers on outside click
  document.addEventListener("click", () => {
    el.langPopover.classList.add("hidden");
    el.langPillBtn.setAttribute("aria-expanded", "false");
    el.exportMenu.classList.add("hidden");
  });

  // Today Hub CTAs
  el.btnStartDaily.addEventListener("click", () => {
    const goal = state.dailyGoal || 10;
    startFlashcardSession(pickDailyDeck(goal), `Daily ${goal}`);
  });
  el.btnTodayQuiz.addEventListener("click", () => {
    setView("quiz");
    startQuiz();
  });
  el.btnTodayAllPacks.addEventListener("click", () => setView("packs"));

  // Flashcard controls
  el.btnFcBack.addEventListener("click", () => {
    state.fc.active = false;
    el.fcSession.classList.add("hidden");
    el.todayHub.classList.remove("hidden");
    renderTodayHub();
  });
  el.fcCard.addEventListener("click", (e) => {
    if (e.target.closest(".audio-btn")) return;
    flipFlashcard();
  });
  el.btnFcReveal.addEventListener("click", flipFlashcard);
  el.btnFcGotit.addEventListener("click", () => rateFlashcard(true));
  el.btnFcTricky.addEventListener("click", () => rateFlashcard(false));
  el.btnFcAudio.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = state.fc.deck[state.fc.index];
    if (card) speakWord(card.tgt, state.target, false);
  });
  el.btnFcSlow.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = state.fc.deck[state.fc.index];
    if (card) speakWord(card.tgt, state.target, true);
  });
  el.btnFcToQuiz.addEventListener("click", () => {
    setView("quiz");
    startQuiz();
  });
  el.btnFcMore.addEventListener("click", () => {
    startFlashcardSession(pickDailyDeck(10), "Bonus 10");
  });
  el.btnFcDone.addEventListener("click", () => {
    state.fc.active = false;
    el.fcSession.classList.add("hidden");
    el.todayHub.classList.remove("hidden");
    renderTodayHub();
  });

  // Quiz controls
  el.btnQuizTrue.addEventListener("click", () => answerQuiz(true));
  el.btnQuizFalse.addEventListener("click", () => answerQuiz(false));
  el.btnQuizNext.addEventListener("click", nextQuizRound);
  el.btnQuizReplay.addEventListener("click", startQuiz);
  el.btnQuizToToday.addEventListener("click", () => setView("today"));
  el.btnQuizAudio.addEventListener("click", () => {
    const r = state.quiz.rounds[state.quiz.index];
    if (r) speakWord(r.tgt, state.target, false);
  });
  el.btnQuizSlow.addEventListener("click", () => {
    const r = state.quiz.rounds[state.quiz.index];
    if (r) speakWord(r.tgt, state.target, true);
  });

  // Explorer controls
  el.tabCognates.addEventListener("click", () => {
    state.explorerTab = "cognates";
    state.page = 1;
    renderExplorerTable();
  });
  el.tabFF.addEventListener("click", () => {
    state.explorerTab = "ff";
    state.page = 1;
    renderExplorerTable();
  });
  el.btnToggleAdvanced.addEventListener("click", () => {
    el.advancedPanel.classList.toggle("hidden");
  });
  el.btnExportMenu.addEventListener("click", (e) => {
    e.stopPropagation();
    el.exportMenu.classList.toggle("hidden");
  });
  el.btnExportCsv.addEventListener("click", () => {
    el.exportMenu.classList.add("hidden");
    exportCsv();
  });
  el.btnExportAnki.addEventListener("click", () => {
    el.exportMenu.classList.add("hidden");
    exportAnkiTsv();
  });
  el.btnClearPackFilter.addEventListener("click", () => {
    state.activePackFilter = null;
    applyFiltersAndSort();
    renderExplorerTable();
  });

  el.tierSelect.addEventListener("change", () => {
    state.tier = Number(el.tierSelect.value);
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.hideExact.addEventListener("change", () => {
    state.hideExact = el.hideExact.checked;
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.hideLearned.addEventListener("change", () => {
    state.hideLearned = el.hideLearned.checked;
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.simSlider.addEventListener("input", () => {
    state.minSim = Number(el.simSlider.value);
    el.simValue.textContent = `${Math.round(state.minSim * 100)}%`;
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.balanceSlider.addEventListener("input", () => {
    state.freqWeight = Number(el.balanceSlider.value);
    state.sortCognates = { key: "roi", dir: "desc" };
    updateBalanceLabel();
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.showAdvancedCols.addEventListener("change", () => {
    state.showAdvancedCols = el.showAdvancedCols.checked;
    renderExplorerTable();
  });
  el.searchInput.addEventListener("input", () => {
    state.search = el.searchInput.value;
    applyFiltersAndSort();
    renderExplorerTable();
  });
  el.btnPrev.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      renderExplorerTable();
    }
  });
  el.btnNext.addEventListener("click", () => {
    state.page += 1;
    renderExplorerTable();
  });

  // Explorer delegated clicks (audio + mark learned)
  el.views.explorer.addEventListener("click", (e) => {
    const speakBtn = e.target.closest("[data-speak]");
    if (speakBtn) {
      speakWord(speakBtn.dataset.speak, state.target, false);
      return;
    }
    const learnBtn = e.target.closest("[data-toggle-learned]");
    if (learnBtn) {
      const word = learnBtn.dataset.toggleLearned;
      const isNowLearned = !learnBtn.classList.contains("is-learned");
      markWordLearned(word, isNowLearned);
      if (state.hideLearned) applyFiltersAndSort();
      renderExplorerTable();
    }
  });

  // Sortable headers
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const table = btn.dataset.table;
      const key = btn.dataset.sort;
      const ascByDefault = ["rank", "tgt", "src", "lookalike_src", "actual_src"].includes(key);
      if (table === "cognates") {
        state.sortCognates =
          state.sortCognates.key === key
            ? { key, dir: state.sortCognates.dir === "asc" ? "desc" : "asc" }
            : { key, dir: ascByDefault ? "asc" : "desc" };
        sortCognatesList(state.filteredCognates);
      } else {
        state.sortFF =
          state.sortFF.key === key
            ? { key, dir: state.sortFF.dir === "asc" ? "desc" : "asc" }
            : { key, dir: ascByDefault ? "asc" : "desc" };
        sortFalseFriendsList(state.filteredFalseFriends);
      }
      state.page = 1;
      updateSortIndicators();
      renderExplorerTable();
    });
  });

  // Keyboard shortcuts for Flashcards & Quiz
  document.addEventListener("keydown", (e) => {
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;

    if (state.view === "today" && state.fc.active && el.fcComplete.classList.contains("hidden")) {
      if (e.code === "Space") {
        e.preventDefault();
        flipFlashcard();
      } else if (e.key === "ArrowRight" && state.fc.flipped) {
        rateFlashcard(true);
      } else if (e.key === "ArrowLeft" && state.fc.flipped) {
        rateFlashcard(false);
      } else if (e.key.toLowerCase() === "a") {
        const card = state.fc.deck[state.fc.index];
        if (card) speakWord(card.tgt, state.target, false);
      }
    } else if (state.view === "quiz" && el.quizComplete.classList.contains("hidden")) {
      if (!state.quiz.answered && e.key === "1") answerQuiz(true);
      else if (!state.quiz.answered && e.key === "2") answerQuiz(false);
      else if (state.quiz.answered && (e.key === "Enter" || e.code === "Space")) {
        e.preventDefault();
        nextQuizRound();
      } else if (e.key.toLowerCase() === "a") {
        const r = state.quiz.rounds[state.quiz.index];
        if (r) speakWord(r.tgt, state.target, false);
      }
    }
  });
}

async function init() {
  wireEvents();
  updateBalanceLabel();

  // Restore saved language preferences
  if (state.progress.prefs?.target) state.target = state.progress.prefs.target;
  if (Array.isArray(state.progress.prefs?.sources) && state.progress.prefs.sources.length > 0) {
    state.sources = state.progress.prefs.sources;
  }
  if (state.progress.prefs?.dailyGoal) state.dailyGoal = state.progress.prefs.dailyGoal;

  try {
    const resp = await fetch("data/manifest.json");
    if (!resp.ok) throw new Error(`manifest.json not found (${resp.status})`);
    state.manifest = await resp.json();

    const targets = availableTargets();
    if (!targets.includes(state.target) && targets.length > 0) state.target = targets[0];
    const availSources = availableSourcesForTarget(state.target);
    state.sources = state.sources.filter((s) => availSources.includes(s));
    if (state.sources.length === 0 && availSources.length > 0) state.sources = [availSources[0]];

    renderLanguageControls();
    renderHeaderProgress();

    if (!state.progress.onboarded) {
      setView("setup");
      // Preload default datasets quietly in background so clicking Start Learning is instant
      reloadData();
    } else {
      setView("today");
      await reloadData();
    }
  } catch (err) {
    el.globalStatus.textContent = `Could not initialize VocabUp: ${err.message}`;
    el.globalStatus.classList.remove("hidden");
  }
}

init();
