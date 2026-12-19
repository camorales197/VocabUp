const PAGE_SIZE = 75;

const state = {
  manifest: null,
  pairCache: new Map(), // "src-tgt" -> parsed JSON
  target: "fr",
  sources: ["es", "en"],
  activeTab: "cognates", // "cognates" | "ff"
  tier: 5000,
  minSim: 0.70,
  freqWeight: 0.5,
  hideExact: false,
  search: "",
  page: 1,
  sortCognates: { key: "roi", dir: "desc" },
  sortFF: { key: "danger", dir: "desc" },
  mergedCognates: [],
  mergedFalseFriends: [],
  filteredCognates: [],
  filteredFalseFriends: [],
  topN: 5000,
};

const el = {
  targetSelect: document.getElementById("target-select"),
  sourceChips: document.getElementById("source-chips"),
  presetButtons: document.getElementById("preset-buttons"),
  statUnlocked: document.getElementById("stat-unlocked"),
  statUnlockedSub: document.getElementById("stat-unlocked-sub"),
  statBreakdownBar: document.getElementById("stat-breakdown-bar"),
  statBreakdownLegend: document.getElementById("stat-breakdown-legend"),
  statFF: document.getElementById("stat-ff"),
  statFFSub: document.getElementById("stat-ff-sub"),
  tabCognates: document.getElementById("tab-cognates"),
  tabFF: document.getElementById("tab-ff"),
  tabCountCognates: document.getElementById("tab-count-cognates"),
  tabCountFF: document.getElementById("tab-count-ff"),
  searchInput: document.getElementById("search-input"),
  cognateFilters: document.getElementById("cognate-filters"),
  tierSelect: document.getElementById("tier-select"),
  simSlider: document.getElementById("sim-slider"),
  simValue: document.getElementById("sim-value"),
  balanceSlider: document.getElementById("balance-slider"),
  balanceLabel: document.getElementById("balance-label"),
  roiTipWeights: document.getElementById("roi-tip-weights"),
  hideExact: document.getElementById("hide-exact"),
  statusBanner: document.getElementById("status-banner"),
  cognatesPanel: document.getElementById("cognates-panel"),
  ffPanel: document.getElementById("ff-panel"),
  cognatesTbody: document.getElementById("cognates-tbody"),
  ffTbody: document.getElementById("ff-tbody"),
  paginationBar: document.getElementById("pagination-bar"),
  paginationInfo: document.getElementById("pagination-info"),
  btnPrev: document.getElementById("btn-prev"),
  btnNext: document.getElementById("btn-next"),
  btnExportCsv: document.getElementById("btn-export-csv"),
  btnExportAnki: document.getElementById("btn-export-anki"),
};

const DEFAULT_FLAGS = {
  es: "🇪🇸",
  fr: "🇫🇷",
  en: "🇬🇧",
  it: "🇮🇹",
  pt: "🇵🇹",
  de: "🇩🇪",
  nl: "🇳🇱",
};

function langInfo(code) {
  const fromManifest = state.manifest?.languages?.[code];
  if (fromManifest) {
    return {
      ...fromManifest,
      flag: fromManifest.flag || DEFAULT_FLAGS[code] || "🌐",
    };
  }
  return {
    code,
    name: code.toUpperCase(),
    native_name: code.toUpperCase(),
    color: "#64748b",
    flag: DEFAULT_FLAGS[code] || "🌐",
  };
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function computeRoi(zipf, formSim, freqWeight) {
  const alpha = freqWeight;
  const beta = 1 - freqWeight;
  const normZipf = Math.min(1, Math.max(0.05, (zipf - 2.5) / (6.5 - 2.5)));
  const simClamped = Math.min(1, Math.max(0, formSim));
  return Math.pow(normZipf, alpha) * Math.pow(simClamped, beta);
}

function availableSourcesForTarget(target) {
  if (!state.manifest) return [];
  return state.manifest.pairs
    .filter((p) => p.target === target)
    .map((p) => p.source);
}

function availableTargets() {
  if (!state.manifest) return [];
  return [...new Set(state.manifest.pairs.map((p) => p.target))];
}

async function fetchPair(src, tgt) {
  const key = `${src}-${tgt}`;
  if (state.pairCache.has(key)) {
    return state.pairCache.get(key);
  }
  const resp = await fetch(`data/${key}.json`);
  if (!resp.ok) {
    throw new Error(`Could not load dataset data/${key}.json (${resp.status})`);
  }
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

  // Merge false friends across all selected source languages, annotating
  // if the target word is actually a true friend in another selected language.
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
}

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
      // Sort by true-friend note presence first, then danger score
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
    if (arrow) {
      arrow.textContent = isActive ? (activeSort.dir === "asc" ? "▲" : "▼") : "⇅";
    }
  });
}

function applyFiltersAndSort() {
  const q = state.search.trim().toLowerCase();

  // Filter & rank cognates
  const cognates = [];
  for (const item of state.mergedCognates) {
    if (item.rank > state.tier) continue;
    if (item.best.form_sim < state.minSim) continue;
    if (state.hideExact && item.best.exact) continue;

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

  // Filter & sort false friends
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

function renderStats() {
  const tierCap = Math.min(state.tier, state.topN);
  const unlockedCount = state.filteredCognates.length;
  const pct = tierCap > 0 ? ((100 * unlockedCount) / tierCap).toFixed(1) : "0.0";

  el.statUnlocked.textContent = `${unlockedCount.toLocaleString()} / ${tierCap.toLocaleString()}`;
  el.statUnlockedSub.textContent = `${pct}% of top ${tierCap.toLocaleString()} words at ≥ ${Math.round(state.minSim * 100)}% similarity`;

  // Per-source primary unlock breakdown
  const counts = new Map();
  for (const s of state.sources) counts.set(s, 0);
  for (const item of state.filteredCognates) {
    const lang = item.best.lang;
    counts.set(lang, (counts.get(lang) || 0) + 1);
  }

  el.statBreakdownBar.innerHTML = "";
  el.statBreakdownLegend.innerHTML = "";

  for (const s of state.sources) {
    const count = counts.get(s) || 0;
    const share = unlockedCount > 0 ? (100 * count) / unlockedCount : 0;
    const info = langInfo(s);

    const seg = document.createElement("div");
    seg.className = "stacked-segment";
    seg.style.width = `${share}%`;
    seg.style.background = info.color;
    seg.title = `${info.name}: ${count} words (${share.toFixed(1)}%)`;
    el.statBreakdownBar.appendChild(seg);

    const item = document.createElement("span");
    item.className = "legend-item";
    item.innerHTML = `<span class="legend-dot" style="background:${info.color}"></span><span class="flag-icon">${info.flag}</span><strong>${escapeHtml(info.code.toUpperCase())}</strong> ${count.toLocaleString()} (${share.toFixed(0)}%)`;
    el.statBreakdownLegend.appendChild(item);
  }

  el.statFF.textContent = state.filteredFalseFriends.length.toLocaleString();
  el.statFFSub.textContent = `Across ${state.sources.map((s) => `${langInfo(s).flag} ${s.toUpperCase()}`).join(" + ") || "—"}`;

  el.tabCountCognates.textContent = state.filteredCognates.length.toLocaleString();
  el.tabCountFF.textContent = state.filteredFalseFriends.length.toLocaleString();
}

function renderTable() {
  const isCog = state.activeTab === "cognates";
  el.cognatesPanel.classList.toggle("hidden", !isCog);
  el.ffPanel.classList.toggle("hidden", isCog);
  el.cognateFilters.classList.toggle("hidden", !isCog);

  const list = isCog ? state.filteredCognates : state.filteredFalseFriends;
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, totalPages);

  const start = (state.page - 1) * PAGE_SIZE;
  const slice = list.slice(start, start + PAGE_SIZE);

  if (state.sources.length === 0) {
    el.statusBanner.textContent = "Select at least one source language above to explore cognates.";
    el.statusBanner.classList.remove("hidden");
  } else if (list.length === 0) {
    el.statusBanner.textContent = "No words match your current filters. Try lowering the similarity threshold or clearing the search.";
    el.statusBanner.classList.remove("hidden");
  } else {
    el.statusBanner.classList.add("hidden");
  }

  if (isCog) {
    el.cognatesTbody.innerHTML = slice
      .map((item) => {
        const bridgesHtml = item.bridges
          .map((b, idx) => {
            const info = langInfo(b.lang);
            const cls = idx === 0 ? "bridge-pill primary" : "bridge-pill";
            return `<span class="${cls}" style="--lang-color:${info.color}" title="${escapeHtml(info.name)} • form ${Math.round(b.form_sim * 100)}% • semantic ${Math.round(b.sem_sim * 100)}%">
              <span class="flag-icon">${info.flag}</span>
              <span class="lang-code">${escapeHtml(b.lang)}</span>
              <span>${escapeHtml(b.src)}</span>
            </span>`;
          })
          .join("");

        const exactTag = item.best.exact ? `<span class="exact-tag">Exact</span>` : "";
        const simPct = Math.round(item.best.form_sim * 100);
        const semPct = Math.round(item.best.sem_sim * 100);

        return `<tr>
          <td><span class="rank-pill" title="Zipf frequency: ${item.zipf}">#${item.rank}</span></td>
          <td><span class="target-word">${escapeHtml(item.tgt)}</span>${exactTag}</td>
          <td><div class="bridge-list">${bridgesHtml}</div></td>
          <td>
            <div class="sim-cell">
              <div class="sim-bar"><div class="sim-fill" style="width:${simPct}%"></div></div>
              <span class="mono">${simPct}%</span>
            </div>
          </td>
          <td class="mono muted">${semPct}%</td>
          <td class="mono"><strong>${item.roi.toFixed(2)}</strong></td>
        </tr>`;
      })
      .join("");
  } else {
    el.ffTbody.innerHTML = slice
      .map((ff) => {
        const info = langInfo(ff.source_lang);
        const simPct = Math.round(ff.form_sim * 100);
        const noteHtml =
          ff.true_friend_bridges.length > 0
            ? ff.true_friend_bridges
                .map((b) => {
                  const bInfo = langInfo(b.lang);
                  return `<span class="true-friend-note">✓ True friend in ${bInfo.flag} ${escapeHtml(b.lang.toUpperCase())}: ${escapeHtml(b.src)}</span>`;
                })
                .join(" ")
            : `<span class="muted">Divergent meaning (${Math.round(ff.sem_sim * 100)}% sem)</span>`;

        return `<tr>
          <td><span class="rank-pill" title="Zipf frequency: ${ff.zipf}">#${ff.rank}</span></td>
          <td><span class="target-word">${escapeHtml(ff.tgt)}</span></td>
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
      ? `Showing ${start + 1}–${Math.min(start + PAGE_SIZE, list.length)} of ${list.length.toLocaleString()} results (Page ${state.page} of ${totalPages})`
      : "0 results";
  el.btnPrev.disabled = state.page <= 1;
  el.btnNext.disabled = state.page >= totalPages;
}

function renderLanguageControls() {
  const targets = availableTargets();
  el.targetSelect.innerHTML = targets
    .map((code) => {
      const info = langInfo(code);
      return `<option value="${escapeHtml(code)}" ${code === state.target ? "selected" : ""}>${info.flag} ${escapeHtml(info.name)} (${escapeHtml(info.native_name)})</option>`;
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
    btn.innerHTML = `<span class="flag-icon">${info.flag}</span>${escapeHtml(info.name)} (${escapeHtml(code.toUpperCase())})`;
    btn.addEventListener("click", () => toggleSource(code));
    el.sourceChips.appendChild(btn);
  }

  // Presets relevant to the current target language
  const tgtFlag = langInfo(state.target).flag;
  const tgtLabel = `${tgtFlag} ${state.target.toUpperCase()}`;
  const fmtSrc = (codes) => codes.map((c) => `${langInfo(c).flag} ${c.toUpperCase()}`).join(" + ");

  const presets = [];
  if (sources.includes("es")) presets.push({ label: `${fmtSrc(["es"])} → ${tgtLabel}`, sources: ["es"] });
  if (sources.includes("en")) presets.push({ label: `${fmtSrc(["en"])} → ${tgtLabel}`, sources: ["en"] });
  if (sources.includes("nl")) presets.push({ label: `${fmtSrc(["nl"])} → ${tgtLabel}`, sources: ["nl"] });
  if (sources.includes("es") && sources.includes("en")) {
    presets.push({ label: `${fmtSrc(["es", "en"])} → ${tgtLabel}`, sources: ["es", "en"] });
  }
  if (["es", "en", "fr"].every((s) => sources.includes(s))) {
    presets.push({ label: `${fmtSrc(["es", "en", "fr"])} → ${tgtLabel}`, sources: ["es", "en", "fr"] });
  }
  if (["es", "en", "it", "pt"].every((s) => sources.includes(s))) {
    presets.push({ label: `${fmtSrc(["es", "en", "it", "pt"])} → ${tgtLabel}`, sources: ["es", "en", "it", "pt"] });
  }
  if (sources.length >= 4) {
    presets.push({ label: `🌐 All ${sources.length} → ${tgtLabel}`, sources: [...sources] });
  }

  el.presetButtons.innerHTML = "";
  const activeKey = [...state.sources].sort().join(",");
  for (const preset of presets) {
    const presetKey = [...preset.sources].sort().join(",");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-btn ${activeKey === presetKey ? "active" : ""}`;
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      state.sources = [...preset.sources];
      reloadData();
    });
    el.presetButtons.appendChild(btn);
  }
}

function toggleSource(code) {
  if (state.sources.includes(code)) {
    state.sources = state.sources.filter((s) => s !== code);
  } else {
    state.sources = [...state.sources, code];
  }
  reloadData();
}

async function reloadData() {
  renderLanguageControls();
  if (state.sources.length === 0) {
    state.mergedCognates = [];
    state.mergedFalseFriends = [];
    applyFiltersAndSort();
    renderStats();
    renderTable();
    return;
  }

  el.statusBanner.textContent = "Loading language datasets...";
  el.statusBanner.classList.remove("hidden");

  try {
    const datasets = await Promise.all(state.sources.map((s) => fetchPair(s, state.target)));
    mergeDatasets(datasets);
    applyFiltersAndSort();
    renderStats();
    renderTable();
  } catch (err) {
    el.statusBanner.textContent = `Error loading data: ${err.message}`;
    el.statusBanner.classList.remove("hidden");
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
  if (state.activeTab === "cognates") {
    const header = ["rank", "target_word", "best_source_lang", "best_source_word", "all_bridges", "form_sim", "sem_sim", "zipf", "roi"];
    const rows = state.filteredCognates.map((item) => [
      item.rank,
      item.tgt,
      item.best.lang,
      item.best.src,
      item.bridges.map((b) => `${b.lang}:${b.src}`).join(" | "),
      item.best.form_sim,
      item.best.sem_sim,
      item.zipf,
      item.roi.toFixed(4),
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    downloadFile(`vocabup_${srcTag}_to_${state.target}_cognates.csv`, csv, "text/csv;charset=utf-8");
  } else {
    const header = ["rank", "target_word", "trap_lang", "lookalike_word", "actual_meaning", "form_sim", "sem_sim"];
    const rows = state.filteredFalseFriends.map((ff) => [
      ff.rank,
      ff.tgt,
      ff.source_lang,
      ff.lookalike_src,
      ff.actual_src.join("; "),
      ff.form_sim,
      ff.sem_sim,
    ]);
    const csv = [header, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
    downloadFile(`vocabup_${srcTag}_to_${state.target}_false_friends.csv`, csv, "text/csv;charset=utf-8");
  }
}

function exportAnkiTsv() {
  const srcTag = state.sources.join("_") || "none";
  if (state.activeTab === "cognates") {
    const lines = state.filteredCognates.map((item) => {
      const front = item.tgt;
      const bridges = item.bridges.map((b) => `[${b.lang.toUpperCase()}] ${b.src}`).join(" · ");
      const back = `${bridges} (Rank #${item.rank}, Sim ${Math.round(item.best.form_sim * 100)}%)`;
      const tags = `vocabup cognate ${state.target} ${item.best.lang}`;
      return `${front}\t${back}\t${tags}`;
    });
    downloadFile(`vocabup_${srcTag}_to_${state.target}_anki.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
  } else {
    const lines = state.filteredFalseFriends.map((ff) => {
      const front = `${ff.tgt} (⚠️ False friend with [${ff.source_lang.toUpperCase()}] ${ff.lookalike_src})`;
      const back = `Actually means: ${ff.actual_src.join(", ")} (Rank #${ff.rank})`;
      const tags = `vocabup false_friend ${state.target} ${ff.source_lang}`;
      return `${front}\t${back}\t${tags}`;
    });
    downloadFile(`vocabup_${srcTag}_to_${state.target}_false_friends_anki.tsv`, lines.join("\n"), "text/tab-separated-values;charset=utf-8");
  }
}

function wireEvents() {
  el.targetSelect.addEventListener("change", () => {
    state.target = el.targetSelect.value;
    const avail = availableSourcesForTarget(state.target);
    state.sources = state.sources.filter((s) => avail.includes(s));
    if (state.sources.length === 0 && avail.length > 0) {
      state.sources = [avail[0]];
    }
    reloadData();
  });

  el.tabCognates.addEventListener("click", () => {
    state.activeTab = "cognates";
    state.page = 1;
    el.tabCognates.classList.add("active");
    el.tabCognates.setAttribute("aria-selected", "true");
    el.tabFF.classList.remove("active");
    el.tabFF.setAttribute("aria-selected", "false");
    renderTable();
  });

  el.tabFF.addEventListener("click", () => {
    state.activeTab = "ff";
    state.page = 1;
    el.tabFF.classList.add("active");
    el.tabFF.setAttribute("aria-selected", "true");
    el.tabCognates.classList.remove("active");
    el.tabCognates.setAttribute("aria-selected", "false");
    renderTable();
  });

  el.tierSelect.addEventListener("change", () => {
    state.tier = Number(el.tierSelect.value);
    applyFiltersAndSort();
    renderStats();
    renderTable();
  });

  el.simSlider.addEventListener("input", () => {
    state.minSim = Number(el.simSlider.value);
    el.simValue.textContent = `${Math.round(state.minSim * 100)}%`;
    applyFiltersAndSort();
    renderStats();
    renderTable();
  });

  el.balanceSlider.addEventListener("input", () => {
    state.freqWeight = Number(el.balanceSlider.value);
    state.sortCognates = { key: "roi", dir: "desc" };
    updateBalanceLabel();
    applyFiltersAndSort();
    renderTable();
  });

  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const table = btn.dataset.table;
      const key = btn.dataset.sort;
      const ascByDefault = ["rank", "tgt", "src", "lookalike_src", "actual_src"].includes(key);

      if (table === "cognates") {
        if (state.sortCognates.key === key) {
          state.sortCognates.dir = state.sortCognates.dir === "asc" ? "desc" : "asc";
        } else {
          state.sortCognates = { key, dir: ascByDefault ? "asc" : "desc" };
        }
        sortCognatesList(state.filteredCognates);
      } else {
        if (state.sortFF.key === key) {
          state.sortFF.dir = state.sortFF.dir === "asc" ? "desc" : "asc";
        } else {
          state.sortFF = { key, dir: ascByDefault ? "asc" : "desc" };
        }
        sortFalseFriendsList(state.filteredFalseFriends);
      }
      state.page = 1;
      updateSortIndicators();
      renderTable();
    });
  });

  el.hideExact.addEventListener("change", () => {
    state.hideExact = el.hideExact.checked;
    applyFiltersAndSort();
    renderStats();
    renderTable();
  });

  el.searchInput.addEventListener("input", () => {
    state.search = el.searchInput.value;
    applyFiltersAndSort();
    renderTable();
  });

  el.btnPrev.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      renderTable();
    }
  });

  el.btnNext.addEventListener("click", () => {
    state.page += 1;
    renderTable();
  });

  el.btnExportCsv.addEventListener("click", exportCsv);
  el.btnExportAnki.addEventListener("click", exportAnkiTsv);
}

async function init() {
  wireEvents();
  updateBalanceLabel();

  try {
    const resp = await fetch("data/manifest.json");
    if (!resp.ok) throw new Error(`manifest.json not found (${resp.status})`);
    state.manifest = await resp.json();

    const targets = availableTargets();
    if (!targets.includes(state.target) && targets.length > 0) {
      state.target = targets[0];
    }
    const availSources = availableSourcesForTarget(state.target);
    state.sources = state.sources.filter((s) => availSources.includes(s));
    if (state.sources.length === 0 && availSources.length > 0) {
      state.sources = [availSources[0]];
    }

    await reloadData();
  } catch (err) {
    el.statusBanner.textContent = `Could not initialize VocabUp: ${err.message}. Run the offline pipeline to generate docs/data/manifest.json.`;
    el.statusBanner.classList.remove("hidden");
  }
}

init();
