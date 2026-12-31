/**
 * Sabbath School Module — Full Adventech API v2 integration via /api/proxy with:
 *  - Language picker (FR, SW, KIN, EN + searchable full list)
 *  - Quarterlies & lessons with auto current-week detection
 *  - Offline week & full-quarter caching in IndexedDB
 *  - Smooth day-by-day reader with swipe/arrows
 *  - Clickable Bible verses modal (copy & share)
 *  - Multi-color paragraph highlighting & personal notes/answers persisted in IndexedDB/localStorage
 *  - Official PDF viewing & download + print/export PDF
 *  - Floating audio player: Gemini AI Studio voices (Male/Female/Duo + 4-step free API key tutorial
 *    + IndexedDB offline WAV caching + download) + native browser speech fallback with live highlight sync
 */
import { t, tf } from "./i18n.js";
import { idbGet, idbSet, idbKeys, NotesStore, Settings, StatsStore } from "./storage.js";
import { openPdfModal, proxiedUrl, directOrProxiedImg } from "./pdfViewer.js";
import { generateOrLoadGeminiWav, speakElementsWithSync, stopBrowserSpeech } from "./speech.js";

const API_BASE = "https://sabbath-school.adventech.io/api/v2";
const RECOMMENDED_LANGS = ["fr", "sw", "kin", "en"];

function mapAppLangToSs(appLang) {
  if (appLang === "rw") return "kin";
  if (appLang === "sw") return "sw";
  if (appLang === "en") return "en";
  return "fr";
}

function parseDdMmYyyy(str) {
  if (!str) return null;
  const parts = String(str).trim().split("/");
  if (parts.length !== 3) return null;
  const d = parseInt(parts[0], 10), m = parseInt(parts[1], 10), y = parseInt(parts[2], 10);
  if (!d || !m || !y) return null;
  return new Date(y, m - 1, d);
}

function inDateRange(now, sStr, eStr) {
  const s = parseDdMmYyyy(sStr);
  const e = parseDdMmYyyy(eStr);
  if (!s || !e) return false;
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return t0 >= s.getTime() && t0 <= e.getTime();
}

async function fetchJsonCached(url, cacheKey, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = await idbGet("ss_cache", cacheKey);
    if (cached) return cached;
  }
  try {
    const res = await fetch(proxiedUrl(url), { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    await idbSet("ss_cache", cacheKey, data);
    return data;
  } catch (err) {
    const fallback = await idbGet("ss_cache", cacheKey);
    if (fallback) return fallback;
    throw err;
  }
}

export async function countCachedSsLessons() {
  const keys = await idbKeys("ss_cache");
  return keys.filter((k) => String(k).startsWith("lesson_")).length;
}

let activeAudio = null;
let activeSpeechHandle = null;

export function stopSsAudio() {
  if (activeAudio) {
    try { activeAudio.pause(); } catch {}
    activeAudio = null;
  }
  if (activeSpeechHandle) {
    activeSpeechHandle.cancel();
    activeSpeechHandle = null;
  }
  stopBrowserSpeech();
  const bar = document.getElementById("ss-floating-audio");
  if (bar) {
    bar.classList.add("hidden");
    bar.innerHTML = "";
  }
}

export function createSabbathSchoolController({ container, lang, setHeader, openModal, closeModal, showToast }) {
  let ssLang = Settings.getSsLang() || mapAppLangToSs(lang);
  let state = {
    view: "quarterlies", // quarterlies | lessons | read
    languages: [],
    quarterlies: [],
    currentQuarterly: null,
    lessons: [],
    currentLesson: null,
    lessonDetails: null,
    days: [],
    currentDayIdx: 0,
    dayRead: null,
    audioTracks: [],
    hlColor: "yellow",
    hlMode: false,
  };

  const escapeHtml = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const updateFloatingBar = (isPlaying, label, onToggle, onStop, onVoicePicker, onDownloadWav = null) => {
    const bar = document.getElementById("ss-floating-audio");
    if (!bar) return;
    bar.classList.remove("hidden");
    bar.innerHTML = `
      <button class="icon-btn" id="fa-toggle" style="width:34px;height:34px;font-size:16px;color:#FAE8B2;">${isPlaying ? "⏸" : "▶"}</button>
      <span style="font-size:12.5px;font-weight:700;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(label)}</span>
      <button class="icon-btn" id="fa-voice" title="${t("ss_voice_picker_title", lang)}" style="width:34px;height:34px;font-size:15px;color:#fff;">🎙</button>
      ${onDownloadWav ? `<button class="icon-btn" id="fa-dl" title="${t("ss_download_ai_audio", lang)}" style="width:34px;height:34px;font-size:15px;color:#72D69B;">⬇</button>` : ""}
      <button class="icon-btn" id="fa-stop" title="Stop" style="width:32px;height:32px;font-size:14px;color:#FCA5A5;">✕</button>
    `;
    document.getElementById("fa-toggle").onclick = onToggle;
    document.getElementById("fa-stop").onclick = onStop;
    document.getElementById("fa-voice").onclick = onVoicePicker;
    if (onDownloadWav) document.getElementById("fa-dl").onclick = onDownloadWav;
  };

  const openGeminiTutorialModal = () => {
    const currentKey = Settings.getGeminiKey();
    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>✨ ${t("ss_cloud_tutorial_title", lang)}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack">
          <p style="margin:0;font-weight:700;color:var(--primary);">${t("ss_cloud_tutorial_intro", lang)}</p>
          <div style="background:var(--surface-variant);border-radius:12px;padding:12px;font-size:13px;line-height:1.65;">
            <div>${t("ss_cloud_step_1", lang)}</div>
            <div>${t("ss_cloud_step_2", lang)}</div>
            <div>${t("ss_cloud_step_3", lang)}</div>
            <div>${t("ss_cloud_step_4", lang)}</div>
          </div>
          <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-block" style="text-decoration:none;">
            🌐 ${t("ss_cloud_open_aistudio", lang)}
          </a>
          <div class="row">
            <input type="password" id="gem-key-input" class="text-input grow" placeholder="AIzaSy..." value="${escapeHtml(currentKey)}" />
            <button class="btn btn-outline" id="gem-paste-btn">${t("ss_cloud_paste_key", lang)}</button>
          </div>
          <div id="gem-status" style="font-size:12px;font-weight:700;color:var(--tertiary);">
            ${currentKey.startsWith("AIza") ? `✓ ${t("ss_cloud_key_valid", lang)}` : ""}
          </div>
          <div class="row" style="gap:8px;">
            <button class="btn btn-gold grow" id="gem-save-btn">${t("save", lang)}</button>
            ${currentKey ? `<button class="btn btn-outline" id="gem-clear-btn">Effacer</button>` : ""}
          </div>
        </div>
      </div>
    `);
    document.getElementById("gem-paste-btn")?.addEventListener("click", async () => {
      try {
        const txt = await navigator.clipboard.readText();
        const inp = document.getElementById("gem-key-input");
        if (inp) inp.value = txt.trim();
      } catch {
        showToast("Collez manuellement avec Ctrl+V");
      }
    });
    document.getElementById("gem-save-btn")?.addEventListener("click", () => {
      const val = document.getElementById("gem-key-input")?.value.trim() || "";
      Settings.setGeminiKey(val);
      showToast(val.startsWith("AIza") ? t("ss_cloud_key_valid", lang) : t("save", lang));
      closeModal();
    });
    document.getElementById("gem-clear-btn")?.addEventListener("click", () => {
      Settings.setGeminiKey("");
      showToast("Clé Gemini effacée");
      closeModal();
    });
  };

  const openVoicePicker = () => {
    const hasKey = Settings.getGeminiKey().trim().length > 10;
    const officialTrack = state.audioTracks.find((tr) =>
      tr.targetIndex && state.dayRead?.index && tr.targetIndex === state.dayRead.index
    ) || state.audioTracks.find((tr) =>
      tr.target && state.dayRead?.id && tr.target.includes(state.dayRead.id)
    );

    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>🎙 ${t("ss_voice_picker_title", lang)}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack">
          ${officialTrack ? `
            <button class="settings-tile" id="vp-official">
              <span class="drawer-badge" style="background:rgba(27,107,58,0.16);color:#1B6B3A;">🎧</span>
              <div class="grow">
                <div style="font-weight:700;">${t("ss_voice_official", lang)}</div>
                <div style="font-size:12px;color:var(--on-surface-variant);">${escapeHtml(officialTrack.title || "MP3 officiel")}</div>
              </div>
            </button>
          ` : ""}
          <button class="settings-tile" id="vp-female">
            <span class="drawer-badge" style="background:rgba(124,58,237,0.15);color:#7C3AED;">👩</span>
            <div class="grow">
              <div style="font-weight:700;">${t("ss_voice_female", lang)}</div>
              <div style="font-size:12px;color:var(--on-surface-variant);">${hasKey ? "✨ Gemini AI Studio (Sulafat)" : "Voix naturelle du navigateur"}</div>
            </div>
          </button>
          <button class="settings-tile" id="vp-male">
            <span class="drawer-badge" style="background:rgba(22,58,107,0.15);color:var(--primary);">👨</span>
            <div class="grow">
              <div style="font-weight:700;">${t("ss_voice_male", lang)}</div>
              <div style="font-size:12px;color:var(--on-surface-variant);">${hasKey ? "✨ Gemini AI Studio (Orus)" : "Voix naturelle du navigateur"}</div>
            </div>
          </button>
          <button class="settings-tile" id="vp-duo">
            <span class="drawer-badge" style="background:rgba(217,119,6,0.16);color:#D97706;">👥</span>
            <div class="grow">
              <div style="font-weight:700;">${t("ss_voice_duo", lang)}</div>
              <div style="font-size:12px;color:var(--on-surface-variant);">${hasKey ? "✨ Dialogue IA Homme & Femme" : "Alternance des voix locales"}</div>
            </div>
          </button>
          <button class="btn ${hasKey ? "btn-outline" : "btn-gold"} btn-block" id="vp-gemini-setup">
            ✨ ${hasKey ? t("ss_cloud_studio_active", lang) : t("ss_cloud_studio_setup", lang)}
          </button>
        </div>
      </div>
    `);

    const startMode = (mode) => {
      closeModal();
      playCurrentDay(mode, null);
    };
    document.getElementById("vp-official")?.addEventListener("click", () => { closeModal(); playCurrentDay("OFFICIAL", officialTrack); });
    document.getElementById("vp-female")?.addEventListener("click", () => startMode("FEMALE"));
    document.getElementById("vp-male")?.addEventListener("click", () => startMode("MALE"));
    document.getElementById("vp-duo")?.addEventListener("click", () => startMode("DUO"));
    document.getElementById("vp-gemini-setup")?.addEventListener("click", openGeminiTutorialModal);
  };

  const playCurrentDay = async (mode, officialTrack = null) => {
    stopSsAudio();
    StatsStore.recordSsAudio();
    const contentEl = document.getElementById("ss-reader-body");
    if (!contentEl) return;

    if (mode === "OFFICIAL" && officialTrack?.src) {
      const a = new Audio(proxiedUrl(officialTrack.src));
      activeAudio = a;
      a.play().catch(() => showToast("Lecture audio impossible"));
      updateFloatingBar(true, officialTrack.title || t("ss_voice_official", lang), () => {
        if (a.paused) { a.play(); updateFloatingBar(true, officialTrack.title || "Audio", arguments.callee, stopSsAudio, openVoicePicker); }
        else { a.pause(); }
      }, stopSsAudio, openVoicePicker);
      return;
    }

    const apiKey = Settings.getGeminiKey().trim();
    if (apiKey.length > 10) {
      const dayKey = `${ssLang}_${state.currentQuarterly?.id}_${state.currentLesson?.id}_${state.days[state.currentDayIdx]?.id}_${mode}`;
      updateFloatingBar(false, "✨ Génération voix IA…", () => {}, stopSsAudio, openVoicePicker);
      try {
        const { blob, fromCache } = await generateOrLoadGeminiWav(dayKey, contentEl.textContent || "", ssLang, mode);
        const objUrl = URL.createObjectURL(blob);
        const a = new Audio(objUrl);
        activeAudio = a;
        const dlWav = () => {
          const link = document.createElement("a");
          link.href = objUrl;
          link.download = `EDS_${state.currentLesson?.id}_${state.days[state.currentDayIdx]?.id}.wav`;
          link.click();
        };
        const label = fromCache ? "✨ Studio IA (Hors-ligne)" : "✨ Studio IA Gemini";
        const refreshBar = () => updateFloatingBar(!a.paused, label, () => {
          if (a.paused) a.play(); else a.pause();
          refreshBar();
        }, stopSsAudio, openVoicePicker, dlWav);
        a.onplay = refreshBar;
        a.onpause = refreshBar;
        a.onended = () => stopSsAudio();
        await a.play();
        refreshBar();
        return;
      } catch (e) {
        showToast("Voix IA indisponible — lecture locale");
      }
    }

    // Native Web Speech fallback with live sentence highlighting
    const blocks = Array.from(contentEl.querySelectorAll("p, blockquote, h2, h3, li")).filter((el) => el.textContent.trim().length > 0);
    if (!blocks.length) return;
    activeSpeechHandle = speakElementsWithSync(blocks, ssLang, mode, {
      onEnd: () => stopSsAudio(),
      onError: () => { showToast("Synthèse vocale non disponible sur ce navigateur"); stopSsAudio(); },
    });
    updateFloatingBar(true, t(mode === "FEMALE" ? "ss_voice_female" : mode === "DUO" ? "ss_voice_duo" : "ss_voice_male", lang), () => {
      if (window.speechSynthesis.paused) window.speechSynthesis.resume();
      else window.speechSynthesis.pause();
    }, stopSsAudio, openVoicePicker);
  };

  const openLanguagePicker = async () => {
    if (!state.languages.length) {
      try {
        state.languages = await fetchJsonCached(`${API_BASE}/languages/index.json`, "languages");
      } catch {}
    }
    const draw = (q = "") => {
      const ql = q.toLowerCase();
      const filtered = state.languages.filter((l) => !ql || l.name.toLowerCase().includes(ql) || l.code.toLowerCase().includes(ql));
      const rec = filtered.filter((l) => RECOMMENDED_LANGS.includes(l.code));
      const rest = filtered.filter((l) => !RECOMMENDED_LANGS.includes(l.code)).slice(0, 60);
      openModal(`
        <div class="modal-dialog">
          <div class="modal-header">
            <h2>🌐 ${t("ss_choose_language", lang)}</h2>
            <button class="icon-btn" data-close-modal>✕</button>
          </div>
          <div class="modal-body stack">
            <input type="text" id="ss-lang-search" class="text-input" placeholder="Rechercher une langue..." value="${escapeHtml(q)}" />
            <div class="stack" style="gap:6px;">
              ${rec.map((l) => `<button class="settings-tile" data-pick-lang="${l.code}"><strong class="grow">${escapeHtml(l.name)}</strong><span>${l.code.toUpperCase()}</span></button>`).join("")}
              ${rest.map((l) => `<button class="settings-tile" data-pick-lang="${l.code}"><span class="grow">${escapeHtml(l.name)}</span><span style="opacity:0.7;">${l.code.toUpperCase()}</span></button>`).join("")}
            </div>
          </div>
        </div>
      `);
      document.getElementById("ss-lang-search")?.addEventListener("input", (e) => draw(e.target.value));
      document.querySelectorAll("[data-pick-lang]").forEach((btn) => {
        btn.onclick = () => {
          ssLang = btn.dataset.pickLang;
          Settings.setSsLang(ssLang);
          closeModal();
          loadQuarterlies(true);
        };
      });
    };
    draw();
  };

  const renderLoading = (msg = t("loading", lang)) => {
    container.innerHTML = `<div class="boot-loader" style="min-height:40vh;"><div class="spinner"></div><p>${escapeHtml(msg)}</p></div>`;
  };

  const renderError = (retryFn) => {
    container.innerHTML = `
      <div class="card stack" style="align-items:center;text-align:center;padding:30px;">
        <div style="font-size:40px;">📡</div>
        <p style="margin:0;">${t("ss_network_error", lang)}</p>
        <button class="btn btn-primary" id="ss-retry-btn">${t("retry", lang)}</button>
      </div>`;
    document.getElementById("ss-retry-btn")?.addEventListener("click", retryFn);
  };

  const loadQuarterlies = async (force = false) => {
    stopSsAudio();
    state.view = "quarterlies";
    setHeader(t("sabbath_school", lang), ssLang.toUpperCase(), [
      { label: "🌐", title: t("ss_choose_language", lang), onClick: openLanguagePicker },
      { label: "↻", title: "Actualiser", onClick: () => loadQuarterlies(true) },
    ]);
    renderLoading();
    try {
      state.quarterlies = await fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/index.json`, `quarterlies_${ssLang}`, force);
      renderQuarterlies();
    } catch {
      renderError(() => loadQuarterlies(true));
    }
  };

  const renderQuarterlies = () => {
    const now = new Date();
    const activeQ = state.quarterlies.find((q) => inDateRange(now, q.start_date, q.end_date)) || state.quarterlies[0];
    container.innerHTML = `
      <div class="stack">
        ${activeQ ? `
          <div class="ss-hero row" style="gap:14px;align-items:flex-start;">
            ${activeQ.cover ? `<img src="${directOrProxiedImg(activeQ.cover)}" class="ss-cover" style="width:76px;height:106px;background:#fff;" alt="" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='./assets/images/logo_eds.png'" />` : ""}
            <div class="grow">
              <div class="book-badge kikuu" style="margin-bottom:6px;">${escapeHtml(activeQ.human_date || "")}</div>
              <h2 style="margin:0;font-size:19px;font-family:var(--font-display);">${escapeHtml(activeQ.title)}</h2>
              <p style="margin:6px 0 12px;font-size:12.5px;opacity:0.9;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(activeQ.description || "")}</p>
              <button class="btn btn-gold" id="ss-open-active">📖 ${t("ss_study_now", lang)}</button>
            </div>
          </div>
        ` : ""}
        <div class="stack" style="gap:9px;">
          ${state.quarterlies.slice(0, 24).map((q, i) => `
            <button class="ss-lesson-card ${activeQ && q.id === activeQ.id ? "current" : ""}" data-qidx="${i}">
              ${q.cover ? `<img src="${directOrProxiedImg(q.cover)}" class="ss-cover" style="background:#fff;" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='./assets/images/logo_eds.png'" />` : `<div class="ss-cover" style="display:flex;align-items:center;justify-content:center;">📘</div>`}
              <div class="grow">
                <div style="font-size:11px;font-weight:700;color:var(--primary);">${escapeHtml(q.human_date || "")}</div>
                <div style="font-size:14.5px;font-weight:700;margin:2px 0;">${escapeHtml(q.title)}</div>
                <div style="font-size:12px;color:var(--on-surface-variant);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(q.description || "")}</div>
              </div>
            </button>
          `).join("")}
        </div>
      </div>
    `;
    document.getElementById("ss-open-active")?.addEventListener("click", () => openQuarterly(activeQ));
    container.querySelectorAll("[data-qidx]").forEach((btn) => {
      btn.onclick = () => openQuarterly(state.quarterlies[Number(btn.dataset.qidx)]);
    });
  };

  const openQuarterly = async (q, force = false) => {
    stopSsAudio();
    state.currentQuarterly = q;
    state.view = "lessons";
    setHeader(q.title, q.human_date || ssLang.toUpperCase(), [
      { label: "🌐", title: t("ss_choose_language", lang), onClick: openLanguagePicker },
      { label: "↻", title: "Actualiser", onClick: () => openQuarterly(q, true) },
    ], () => loadQuarterlies(false));
    renderLoading();
    try {
      const details = await fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/${q.id}/index.json`, `qdet_${ssLang}_${q.id}`, force);
      state.lessons = details.lessons || [];
      fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/${q.id}/audio.json`, `audio_${ssLang}_${q.id}`, force)
        .then((tr) => { state.audioTracks = Array.isArray(tr) ? tr : []; })
        .catch(() => { state.audioTracks = []; });
      renderLessons();
    } catch {
      renderError(() => openQuarterly(q, true));
    }
  };

  const renderLessons = async () => {
    const now = new Date();
    const q = state.currentQuarterly;
    const currentL = state.lessons.find((l) => inDateRange(now, l.start_date, l.end_date)) || state.lessons[0];
    const cachedKeys = new Set(await idbKeys("ss_cache"));
    const cachedCount = state.lessons.filter((l) => cachedKeys.has(`lesson_${ssLang}_${q.id}_${l.id}`)).length;

    container.innerHTML = `
      <div class="stack">
        <div class="card row-between" style="flex-wrap:wrap;gap:10px;padding:12px 14px;">
          <div>
            <div style="font-weight:800;font-size:14px;">${tf("ss_offline_count", lang, cachedCount, state.lessons.length)}</div>
            <div style="font-size:11.5px;color:var(--on-surface-variant);">${escapeHtml(q.human_date || "")}</div>
          </div>
          <div class="row">
            ${currentL ? `<button class="btn btn-gold" id="ss-study-curr" style="padding:8px 12px;font-size:12.5px;">📖 ${t("ss_study_now", lang)}</button>` : ""}
            <button class="btn btn-primary" id="ss-dl-quarter" style="padding:8px 12px;font-size:12.5px;">⬇ ${t("ss_download_quarter", lang)}</button>
          </div>
        </div>
        <div id="ss-dl-prog" class="hidden card" style="padding:10px 14px;">
          <div id="ss-dl-prog-label" style="font-size:12.5px;font-weight:700;"></div>
          <div class="progress-track"><div class="progress-fill" id="ss-dl-prog-fill" style="width:0%;"></div></div>
        </div>
        <div class="stack" style="gap:8px;">
          ${state.lessons.map((l, i) => {
            const isCurr = currentL && l.id === currentL.id;
            const isSaved = cachedKeys.has(`lesson_${ssLang}_${q.id}_${l.id}`);
            return `
              <button class="ss-lesson-card ${isCurr ? "current" : ""}" data-lidx="${i}">
                <div class="hymn-num-box kikuu" style="min-width:42px;height:42px;">${escapeHtml(l.id)}</div>
                <div class="grow">
                  <div style="font-size:14px;font-weight:700;">${escapeHtml(l.title)}</div>
                  <div style="font-size:11.5px;color:var(--on-surface-variant);">${escapeHtml(l.start_date || "")} – ${escapeHtml(l.end_date || "")} ${isSaved ? `• <span style="color:var(--tertiary);font-weight:700;">✓ ${t("ss_offline_ready", lang)}</span>` : ""}</div>
                </div>
                <span style="opacity:0.6;">›</span>
              </button>`;
          }).join("")}
        </div>
      </div>
    `;
    document.getElementById("ss-study-curr")?.addEventListener("click", () => openLesson(currentL));
    document.getElementById("ss-dl-quarter")?.addEventListener("click", async () => {
      const box = document.getElementById("ss-dl-prog");
      const lbl = document.getElementById("ss-dl-prog-label");
      const fill = document.getElementById("ss-dl-prog-fill");
      box?.classList.remove("hidden");
      let done = 0;
      for (const l of state.lessons) {
        if (lbl) lbl.textContent = `${t("loading", lang)} ${done + 1} / ${state.lessons.length}`;
        try {
          const det = await fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/${q.id}/lessons/${l.id}/index.json`, `lesson_${ssLang}_${q.id}_${l.id}`, false);
          for (const d of det.days || []) {
            await fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/${q.id}/lessons/${l.id}/days/${d.id}/read/index.json`, `day_${ssLang}_${q.id}_${l.id}_${d.id}`, false);
          }
        } catch {}
        done++;
        if (fill) fill.style.width = `${Math.round((done / Math.max(1, state.lessons.length)) * 100)}%`;
      }
      showToast(`✓ ${done} leçons prêtes hors-ligne !`);
      renderLessons();
    });
    container.querySelectorAll("[data-lidx]").forEach((btn) => {
      btn.onclick = () => openLesson(state.lessons[Number(btn.dataset.lidx)]);
    });
  };

  const openLesson = async (lesson) => {
    stopSsAudio();
    state.currentLesson = lesson;
    state.view = "read";
    const q = state.currentQuarterly;
    renderLoading();
    try {
      const details = await fetchJsonCached(`${API_BASE}/${ssLang}/quarterlies/${q.id}/lessons/${lesson.id}/index.json`, `lesson_${ssLang}_${q.id}_${lesson.id}`, false);
      state.lessonDetails = details;
      state.days = details.days || [];
      if (!state.days.length && details.pdfs?.length) {
        openPdfModal({
          title: lesson.title,
          url: details.pdfs[0].src,
          downloadUrl: details.pdfs[0].src,
          lang,
          openModal,
          closeModal,
        });
        renderLessons();
        return;
      }
      const now = new Date();
      const todayMatch = state.days.findIndex((d) => inDateRange(now, d.date, d.date));
      state.currentDayIdx = todayMatch >= 0 ? todayMatch : 0;
      await loadDay(state.currentDayIdx);
    } catch {
      renderError(() => openLesson(lesson));
    }
  };

  const loadDay = async (idx) => {
    stopSsAudio();
    state.currentDayIdx = Math.max(0, Math.min(state.days.length - 1, idx));
    const q = state.currentQuarterly;
    const l = state.currentLesson;
    const day = state.days[state.currentDayIdx];
    if (!day) return;

    const actions = [
      { label: "🎙", title: t("ss_listen_floating", lang), onClick: openVoicePicker },
    ];
    const pdfRes = state.lessonDetails?.pdfs?.[0];
    if (pdfRes?.src) {
      actions.push({
        label: "📄",
        title: "PDF officiel",
        onClick: () => openPdfModal({ title: pdfRes.title || l.title, url: pdfRes.src, downloadUrl: pdfRes.src, lang, openModal, closeModal }),
      });
    }
    setHeader(day.title || l.title, `${l.title} • ${day.date || ""}`, actions, () => renderLessons());

    renderLoading();
    try {
      state.dayRead = await fetchJsonCached(
        `${API_BASE}/${ssLang}/quarterlies/${q.id}/lessons/${l.id}/days/${day.id}/read/index.json`,
        `day_${ssLang}_${q.id}_${l.id}_${day.id}`,
        false
      );
      StatsStore.recordSsDay(`${ssLang}_${q.id}_${l.id}_${day.id}`);
      renderDayReader();
    } catch {
      renderError(() => loadDay(state.currentDayIdx));
    }
  };

  const openBibleVerseModal = (verseKey, fallbackLabel) => {
    const versions = state.dayRead?.bible || [];
    const found = [];
    for (const v of versions) {
      const txt = v.verses?.[verseKey];
      if (txt) found.push({ name: v.name || "Bible", html: txt });
    }
    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>📖 ${escapeHtml(fallbackLabel || t("ss_bible_verse_title", lang))}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack">
          ${found.length
            ? found.map((f) => `
                <div class="card" style="padding:12px;">
                  <div style="font-size:11px;font-weight:800;color:var(--primary);margin-bottom:6px;">${escapeHtml(f.name)}</div>
                  <div class="ss-content" style="font-size:16px;text-align:left;">${f.html}</div>
                </div>`).join("")
            : `<p>${t("ss_bible_verse_not_found", lang)}</p>`
          }
        </div>
        <div class="modal-footer">
          ${found.length ? `<button class="btn btn-outline" id="bv-copy-btn">📋 ${t("copy", lang)}</button>` : ""}
          <button class="btn btn-primary" data-close-modal>${t("close", lang)}</button>
        </div>
      </div>
    `);
    document.getElementById("bv-copy-btn")?.addEventListener("click", () => {
      const tmp = document.createElement("div");
      tmp.innerHTML = found.map((f) => `${f.name}\n${f.html}`).join("\n\n");
      navigator.clipboard?.writeText(tmp.textContent || "").catch(() => {});
      showToast(t("copied", lang));
    });
  };

  const renderDayReader = () => {
    const day = state.days[state.currentDayIdx];
    const dayKey = `${ssLang}_${state.currentQuarterly.id}_${state.currentLesson.id}_${day.id}`;
    const highlights = NotesStore.getHighlights(dayKey);
    const noteText = NotesStore.getNote(dayKey);

    container.innerHTML = `
      <div class="stack" style="padding-bottom:74px;">
        <div class="ss-day-tabs">
          ${state.days.map((d, i) => `
            <button class="ss-day-tab ${i === state.currentDayIdx ? "active" : ""}" data-didx="${i}">
              ${escapeHtml(d.date || d.title.slice(0, 10))}
            </button>`).join("")}
        </div>

        <div class="card row-between" style="padding:9px 12px;flex-wrap:wrap;">
          <div class="row" style="gap:6px;">
            <span style="font-size:12px;font-weight:700;">🖍 ${t("ss_highlight", lang)} :</span>
            ${["yellow", "green", "blue", "pink"].map((c) => `
              <button class="chip ${state.hlMode && state.hlColor === c ? "selected" : ""}" data-hlc="${c}" style="padding:4px 9px;">
                ${c === "yellow" ? "🟡" : c === "green" ? "🟢" : c === "blue" ? "🔵" : "🌸"}
              </button>`).join("")}
            ${state.hlMode ? `<button class="chip" id="hl-off-btn" style="padding:4px 8px;">✕</button>` : ""}
          </div>
          <button class="btn btn-outline" id="ss-print-btn" style="padding:5px 10px;font-size:11.5px;">🖨 PDF</button>
        </div>

        <article class="card">
          <div style="font-size:11.5px;font-weight:800;color:var(--primary);text-transform:uppercase;">${escapeHtml(day.date || "")}</div>
          <h2 style="margin:4px 0 12px;font-family:var(--font-reading);font-size:22px;color:var(--primary);">${escapeHtml(state.dayRead.title || day.title)}</h2>
          <div class="ss-content" id="ss-reader-body">${state.dayRead.content || ""}</div>
        </article>

        <div class="card stack">
          <label class="field-label">📝 ${t("ss_my_notes", lang)}</label>
          <textarea id="ss-note-input" class="text-area" rows="4" placeholder="${t("ss_notes_placeholder", lang)}">${escapeHtml(noteText)}</textarea>
        </div>

        <div class="row-between">
          <button class="btn btn-outline" id="ss-prev-btn" ${state.currentDayIdx === 0 ? "disabled style='opacity:0.4;'" : ""}>◀ ${t("ss_prev_day", lang)}</button>
          <button class="btn btn-primary" id="ss-next-btn" ${state.currentDayIdx >= state.days.length - 1 ? "disabled style='opacity:0.4;'" : ""}>${t("ss_next_day", lang)} ▶</button>
        </div>
      </div>
    `;

    // Restore paragraph highlights & wire click-to-highlight + clickable Bible verses
    const bodyEl = document.getElementById("ss-reader-body");
    if (bodyEl) {
      const blocks = Array.from(bodyEl.querySelectorAll("p, blockquote, li"));
      blocks.forEach((el, idx) => {
        if (highlights[idx]) el.classList.add(`hl-${highlights[idx]}`);
        el.addEventListener("click", (e) => {
          const anchor = e.target.closest("a.verse");
          if (anchor) {
            e.preventDefault();
            openBibleVerseModal(anchor.getAttribute("verse") || "", anchor.textContent);
            return;
          }
          if (!state.hlMode) return;
          const cur = highlights[idx];
          const next = cur === state.hlColor ? null : state.hlColor;
          el.classList.remove("hl-yellow", "hl-green", "hl-blue", "hl-pink");
          if (next) el.classList.add(`hl-${next}`);
          highlights[idx] = next;
          NotesStore.setHighlight(dayKey, idx, next);
        });
      });
    }

    container.querySelectorAll("[data-didx]").forEach((btn) => {
      btn.onclick = () => loadDay(Number(btn.dataset.didx));
    });
    container.querySelectorAll("[data-hlc]").forEach((btn) => {
      btn.onclick = () => {
        state.hlColor = btn.dataset.hlc;
        state.hlMode = true;
        renderDayReader();
      };
    });
    document.getElementById("hl-off-btn")?.addEventListener("click", () => {
      state.hlMode = false;
      renderDayReader();
    });
    document.getElementById("ss-note-input")?.addEventListener("input", (e) => {
      NotesStore.setNote(dayKey, e.target.value);
    });
    document.getElementById("ss-prev-btn")?.addEventListener("click", () => loadDay(state.currentDayIdx - 1));
    document.getElementById("ss-next-btn")?.addEventListener("click", () => loadDay(state.currentDayIdx + 1));
    document.getElementById("ss-print-btn")?.addEventListener("click", () => window.print());

    // Show floating Listen pill button immediately at bottom of reader
    updateFloatingBar(false, t("ss_listen_floating", lang), openVoicePicker, () => {
      document.getElementById("ss-floating-audio")?.classList.add("hidden");
    }, openVoicePicker);
  };

  loadQuarterlies(false);

  return { destroy: stopSsAudio };
}
