/**
 * Main SPA Entry Point — Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato (PWA v1.0.20)
 * Full A-to-Z parity with Android v1.0.20 + iPhone Safari / PC / Smart TV enhancements.
 */
import { t, tf } from "./i18n.js";
import { Settings, StatsStore } from "./storage.js";
import { matchHymn, matchDualBookNumber, parseKidogoId } from "./search.js";
import { renderSabbathBannerHtml, bindSabbathBanner, stopSabbathTimer, openOneVoice27Modal, ONE_VOICE_27_YOUTUBE_URL } from "./sabbath.js";
import { generateHymnPosterBlob, buildHymnShareText } from "./poster.js";
import { openPdfModal } from "./pdfViewer.js";
import { createSabbathSchoolController, stopSsAudio, countCachedSsLessons } from "./sabbathSchool.js";
import { createPowerPointController } from "./powerpoint.js";
import { openDonationModal } from "./donations.js";
import { openCorrectionModal } from "./correction.js";

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.kwetupazuritech.nyimbozakristo";

const state = {
  hymns: [],
  collections: [],
  audioIds: new Set(),
  audioIdList: [],
  pdfIdList: [],
  lang: Settings.getLang(),
  themeMode: Settings.getTheme(),
  deferredPrompt: null,
  activeController: null,
  currentAudioEl: null,
  tvMode: false,
  cacheStats: { audioCached: 0, pdfCached: 0, apiCached: 0 },
  batchProgress: null,
};

const mainEl = document.getElementById("main-content");
const topbarTitle = document.getElementById("topbar-title");
const topbarSub = document.getElementById("topbar-subtitle");
const topbarActions = document.getElementById("topbar-actions");
const navLeftBtn = document.getElementById("btn-nav-left");
const navLeftIcon = document.getElementById("nav-left-icon");
const drawerEl = document.getElementById("drawer");
const drawerBackdrop = document.getElementById("drawer-backdrop");
const drawerContent = document.getElementById("drawer-content");
const modalRoot = document.getElementById("modal-root");
const toastEl = document.getElementById("toast");

let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3200);
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function isDarkActive() {
  if (state.themeMode === "dark") return true;
  if (state.themeMode === "light") return false;
  return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

function applyAppearance() {
  const dark = isDarkActive();
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", dark ? "#112038" : "#143461");

  const fontName = Settings.getFontFamily();
  const fontMap = {
    Roboto: `"Roboto", system-ui, sans-serif`,
    Serif: `Georgia, "Times New Roman", serif`,
    Cursive: `"Brush Script MT", "Segoe Script", cursive`,
    Monospace: `"Courier New", monospace`,
    "Playfair Display": `"Playfair Display", Georgia, serif`,
    Outfit: `"Outfit", "Roboto", sans-serif`,
  };
  document.documentElement.style.setProperty("--font-reading", fontMap[fontName] || fontMap.Serif);
  document.documentElement.style.setProperty("--hymn-base-size", `${Settings.getFontSize()}px`);
  document.documentElement.style.setProperty("--hymn-weight", Settings.getTextBold() ? "700" : "400");
  document.documentElement.style.setProperty("--hymn-style", Settings.getTextItalic() ? "italic" : "normal");
}

function openModal(html) {
  modalRoot.innerHTML = html;
  modalRoot.classList.remove("hidden");
  modalRoot.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });
}

function closeModal() {
  modalRoot.classList.add("hidden");
  modalRoot.innerHTML = "";
}

modalRoot.addEventListener("click", (e) => {
  if (e.target === modalRoot) closeModal();
});

function setHeader(title, subtitle, actions = [], onBack = null) {
  topbarTitle.textContent = title || t("app_title", state.lang);
  if (subtitle) {
    topbarSub.textContent = subtitle;
    topbarSub.classList.remove("hidden");
  } else {
    topbarSub.classList.add("hidden");
  }

  if (onBack) {
    navLeftIcon.textContent = "←";
    navLeftBtn.setAttribute("aria-label", t("back_desc", state.lang));
    navLeftBtn.onclick = onBack;
  } else {
    navLeftIcon.textContent = "☰";
    navLeftBtn.setAttribute("aria-label", "Menu");
    navLeftBtn.onclick = openDrawer;
  }

  topbarActions.innerHTML = "";
  for (const act of actions) {
    const btn = document.createElement("button");
    btn.className = act.className || "icon-btn";
    btn.innerHTML = act.label;
    if (act.title) btn.title = act.title;
    btn.setAttribute("aria-label", act.title || "");
    btn.onclick = act.onClick;
    topbarActions.appendChild(btn);
  }
}

function openDrawer() {
  const cur = location.hash || "#/";
  drawerContent.innerHTML = `
    <div class="drawer-header">
      <div class="row" style="gap:13px;">
        <img src="./assets/images/app_brand_icon.png" alt="Nyimbo za Kristo" class="drawer-icon-img" />
        <div class="grow">
          <div style="font-family:var(--font-display);font-size:18.5px;font-weight:800;">${t("app_title", state.lang)}</div>
          <div style="display:inline-block;margin-top:4px;padding:2px 8px;border-radius:8px;background:rgba(232,193,90,0.18);border:1px solid rgba(232,193,90,0.5);font-size:10px;font-weight:700;color:#FAE8B2;">Kitabu Kikuu &amp; Shule ya Sabato • SDA</div>
          <div style="font-size:10px;color:#C8D7EE;margin-top:4px;">PWA v1.0.20 • Kwetu Pazuri Tech</div>
        </div>
      </div>
    </div>
    <div class="drawer-group">${t("drawer_group_worship", state.lang)}</div>
    <button class="drawer-item ${cur === "#/" ? "active" : ""}" data-nav="#/"><span class="drawer-badge" style="background:rgba(22,58,107,0.14);color:var(--primary);">🏠</span>${t("hub_nav_home", state.lang)}</button>
    <button class="drawer-item ${cur.startsWith("#/hymns") ? "active" : ""}" data-nav="#/hymns"><span class="drawer-badge cover" style="border:1px solid var(--gold);"><img src="./assets/images/app_brand_icon.png" alt="" /></span>${t("app_title", state.lang)}</button>
    <button class="drawer-item" data-nav="#/settings/STATS"><span class="drawer-badge" style="background:rgba(22,58,107,0.14);color:var(--primary);">📊</span>${t("section_stats", state.lang)}</button>
    <button class="drawer-item" data-nav="#/settings/FAVORITES"><span class="drawer-badge" style="background:rgba(220,38,38,0.14);color:#DC2626;">❤️</span>${t("favorites_title", state.lang)}</button>
    <button class="drawer-item ${cur.startsWith("#/sabbath-school") ? "active" : ""}" data-nav="#/sabbath-school"><span class="drawer-badge" style="background:#fff;border:1px solid var(--outline-variant);"><img src="./assets/images/logo_eds.png" alt="" /></span>${t("sabbath_school", state.lang)}</button>
    <button class="drawer-item ${cur.startsWith("#/powerpoint") ? "active" : ""}" data-nav="#/powerpoint"><span class="drawer-badge" style="background:#FFF3E0;color:#D9531E;">📽</span>${t("sabbath_school_ppt", state.lang)}</button>
    <div class="drawer-divider"></div>
    <div class="drawer-group">${t("settings_title", state.lang)}</div>
    <button class="drawer-item" data-nav="#/settings/APPEARANCE"><span class="drawer-badge" style="background:rgba(124,58,237,0.14);color:#7C3AED;">🎨</span>${t("section_appearance", state.lang)}</button>
    <button class="drawer-item" data-nav="#/settings/LANGUAGE"><span class="drawer-badge" style="background:rgba(15,118,110,0.14);color:#0F766E;">🌐</span>${t("section_languages", state.lang)}</button>
    <button class="drawer-item" data-nav="#/settings/OFFLINE"><span class="drawer-badge" style="background:rgba(27,107,58,0.14);color:#1B6B3A;">⬇</span>${t("section_offline", state.lang)}</button>
    <button class="drawer-item" data-nav="#/settings/ABOUT"><span class="drawer-badge" style="background:rgba(180,83,9,0.14);color:#D97706;">ℹ</span>${t("section_about", state.lang)}</button>
    <div class="drawer-divider"></div>
    <button class="drawer-item" id="dr-corr"><span class="drawer-badge" style="background:rgba(217,119,6,0.14);color:#D97706;">✏️</span>${t("corr_drawer_title", state.lang)}</button>
    <button class="drawer-item" id="dr-share"><span class="drawer-badge" style="background:rgba(21,128,61,0.14);color:#16A34A;">🔗</span>${t("share_app_title", state.lang)}</button>
    <button class="drawer-item" id="dr-install"><span class="drawer-badge" style="background:rgba(232,193,90,0.22);color:#B88416;">📲</span>${t("install_btn", state.lang)} (iPhone/PC/TV)</button>
    <a href="${ONE_VOICE_27_YOUTUBE_URL}" target="_blank" rel="noopener" class="drawer-item" style="text-decoration:none;"><span class="drawer-badge" style="background:#fff;width:auto;padding:0 6px;"><img src="./assets/images/logo_onevoice27.png" style="width:auto;height:18px;" alt="OneVoice27" /></span>Mission for All</a>
  `;
  drawerBackdrop.classList.remove("hidden");
  drawerEl.classList.remove("hidden");
  drawerContent.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.onclick = () => { closeDrawer(); navigate(btn.dataset.nav); };
  });
  document.getElementById("dr-corr")?.addEventListener("click", () => {
    closeDrawer();
    openCorrectionModal(state.hymns, state.lang, null, openModal, closeModal, showToast);
  });
  document.getElementById("dr-share")?.addEventListener("click", () => {
    closeDrawer();
    shareApp();
  });
  document.getElementById("dr-install")?.addEventListener("click", () => {
    closeDrawer();
    triggerInstall();
  });
}

function closeDrawer() {
  drawerBackdrop.classList.add("hidden");
  drawerEl.classList.add("hidden");
}
drawerBackdrop.addEventListener("click", closeDrawer);

function isStandalone() {
  return window.matchMedia?.("(display-mode: standalone)")?.matches || window.navigator.standalone === true;
}

function isIos() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

function triggerInstall() {
  if (state.deferredPrompt) {
    state.deferredPrompt.prompt();
    state.deferredPrompt.userChoice.finally(() => { state.deferredPrompt = null; });
    return;
  }
  openModal(`
    <div class="modal-dialog">
      <div class="modal-header">
        <h2>📲 ${t("install_title", state.lang)}</h2>
        <button class="icon-btn" data-close-modal>✕</button>
      </div>
      <div class="modal-body stack" style="line-height:1.6;">
        <div class="card" style="padding:12px;">
          <strong>🍏 iPhone / iPad (Safari)</strong>
          <p style="margin:4px 0 0;font-size:13px;">1. Appuyez sur le bouton <strong>Partager</strong> (carré avec flèche vers le haut)<br/>2. Choisissez <strong>« Sur l'écran d'accueil »</strong><br/>3. Appuyez sur <strong>Ajouter</strong>.</p>
        </div>
        <div class="card" style="padding:12px;">
          <strong>💻 PC Windows / Mac (Chrome ou Edge)</strong>
          <p style="margin:4px 0 0;font-size:13px;">Cliquez sur l'icône d'installation <strong>⊕</strong> dans la barre d'adresse en haut à droite, puis <strong>Installer</strong>.</p>
        </div>
        <div class="card" style="padding:12px;">
          <strong>📺 Smart TV / Projecteur</strong>
          <p style="margin:4px 0 0;font-size:13px;">Ouvrez le lien dans le navigateur de la TV, puis utilisez le bouton <strong>TV</strong> sur chaque cantique ou PowerPoint pour projeter en plein écran avec les flèches de la télécommande.</p>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-primary" data-close-modal>${t("close", state.lang)}</button>
      </div>
    </div>
  `);
}

function shareApp() {
  const text = `🎶 Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato\n📱 iPhone / PC / TV : ${location.origin}${location.pathname}\n🤖 Android Play Store : ${PLAY_STORE_URL}`;
  if (navigator.share) {
    navigator.share({ title: t("app_full_name", state.lang), text, url: location.href }).catch(() => {});
  } else {
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(t("copied", state.lang));
  }
}

function navigate(hash) {
  location.hash = hash;
}

function cleanupCurrentView() {
  stopSabbathTimer();
  stopSsAudio();
  if (state.currentAudioEl) {
    try { state.currentAudioEl.pause(); } catch {}
    state.currentAudioEl = null;
  }
  if (state.activeController?.destroy) {
    state.activeController.destroy();
    state.activeController = null;
  }
  document.body.classList.remove("tv-projection");
  state.tvMode = false;
  document.querySelector(".tv-exit-fab")?.remove();
}

function router() {
  cleanupCurrentView();
  const raw = (location.hash || "#/").slice(1);
  const [pathPart, qsPart] = raw.split("?");
  const parts = pathPart.split("/").filter(Boolean);
  const qs = new URLSearchParams(qsPart || "");

  if (parts.length === 0) {
    renderHubHome();
  } else if (parts[0] === "hymns") {
    renderHymnalCatalog(qs.get("q") || "");
  } else if (parts[0] === "hymn" && parts[1]) {
    renderHymnReader(Number(parts[1]));
  } else if (parts[0] === "sabbath-school") {
    state.activeController = createSabbathSchoolController({
      container: mainEl,
      lang: state.lang,
      setHeader,
      openModal,
      closeModal,
      showToast,
    });
  } else if (parts[0] === "powerpoint") {
    state.activeController = createPowerPointController({
      container: mainEl,
      lang: state.lang,
      setHeader,
      openModal,
      closeModal,
      showToast,
    });
  } else if (parts[0] === "settings") {
    renderSettings(parts[1] || null);
  } else {
    renderHubHome();
  }
  mainEl.scrollTop = 0;
  window.scrollTo(0, 0);
}

/* =========================================================================
   1. HUB HOME SCREEN (Exact parity with Android HubHomeScreen.kt)
   ========================================================================= */
function renderHubHome() {
  const dark = isDarkActive();
  setHeader(t("app_title", state.lang), "Kitabu Kikuu & Shule ya Sabato • SDA", [
    {
      label: dark ? "☀️" : "🌙",
      className: "icon-btn gold",
      title: t(dark ? "theme_light" : "theme_dark", state.lang),
      onClick: () => {
        state.themeMode = dark ? "light" : "dark";
        Settings.setTheme(state.themeMode);
        applyAppearance();
        renderHubHome();
      },
    },
    {
      label: "❤️",
      className: "icon-btn gold",
      title: t("favorites_title", state.lang),
      onClick: () => navigate("#/settings/FAVORITES"),
    },
  ]);

  let finderMode = "NONE"; // NONE | NUMERIC | TEXT
  let numInput = "";
  let textQuery = "";

  mainEl.innerHTML = `
    <div class="stack">
      ${renderSabbathBannerHtml(state.lang)}

      <!-- Spatial Dual-Book Quick Finder -->
      <div class="quick-finder" id="qf-box">
        <div class="qf-bar">
          <div class="qf-input-wrap" id="qf-input-wrap">
            <span>🔍</span>
            <input type="text" id="qf-text-input" class="qf-input" placeholder="${t("hub_quick_search_hint", state.lang)}" autocomplete="off" />
            <button id="qf-clear-text" class="hidden" style="padding:2px 6px;font-size:14px;">✕</button>
          </div>
          <button class="qf-toggle" id="qf-btn-num">🔢 ${t("hub_keypad_num_mode", state.lang)}</button>
          <button class="qf-toggle secondary" id="qf-btn-abc">⌨ ${t("hub_keypad_text_mode", state.lang)}</button>
        </div>

        <div id="qf-keypad-panel" class="keypad-panel hidden">
          <div class="dual-readout" id="qf-dual-readout"></div>
          <div class="keypad-grid">
            ${["1","2","3","4","5","6","7","8","9","C","0","BACK"].map((k) =>
              `<button class="keypad-btn ${k === "C" ? "clear" : k === "BACK" ? "back" : ""}" data-key="${k}">${k === "BACK" ? "⌫" : k}</button>`
            ).join("")}
          </div>
        </div>

        <div id="qf-text-results" class="qf-results hidden"></div>
      </div>

      <!-- 2x2 Spatial Feature Hub Grid -->
      <div class="hub-grid">
        <button class="hub-card hymns" data-go="#/hymns">
          <div class="hub-card-emblem"><img src="./assets/images/app_brand_icon.png" alt="Nyimbo za Kristo" /></div>
          <div>
            <h2 class="hub-card-title">${t("hub_card_hymns_title", state.lang)}</h2>
            <p class="hub-card-sub">${t("hub_card_hymns_sub", state.lang)}</p>
          </div>
        </button>

        <button class="hub-card ss" data-go="#/sabbath-school">
          <div class="hub-card-emblem white-bg contain"><img src="./assets/images/logo_eds.png" alt="École du Sabbat" /></div>
          <div>
            <h2 class="hub-card-title">${t("sabbath_school", state.lang)}</h2>
            <p class="hub-card-sub">${t("hub_card_ss_sub", state.lang)}</p>
          </div>
        </button>

        <button class="hub-card ppt" data-go="#/powerpoint">
          <div class="hub-card-emblem" style="font-size:30px;">📽</div>
          <div>
            <h2 class="hub-card-title">${t("hub_card_ppt_title", state.lang)}</h2>
            <p class="hub-card-sub">${t("hub_card_ppt_sub", state.lang)}</p>
          </div>
        </button>

        <button class="hub-card settings" data-go="#/settings">
          <div class="hub-card-emblem" style="font-size:30px;">⚙️</div>
          <div>
            <h2 class="hub-card-title">${t("settings_title", state.lang)}</h2>
            <p class="hub-card-sub">${t("hub_card_settings_sub", state.lang)}</p>
          </div>
        </button>
      </div>

      ${!isStandalone() ? `
        <div class="install-banner">
          <span style="font-size:24px;">📲</span>
          <div class="grow">
            <div style="font-size:13.5px;font-weight:800;">${t("install_title", state.lang)}</div>
            <div style="font-size:11.5px;opacity:0.85;">${isIos() ? "Safari → Partager → Sur l'écran d'accueil" : t("install_subtitle", state.lang)}</div>
          </div>
          <button class="btn btn-navy" id="hub-install-btn" style="padding:7px 12px;font-size:12px;">${t("install_btn", state.lang)}</button>
        </div>
      ` : ""}

      <!-- Royal-Navy & Gold Donate Card -->
      <button class="donate-banner" id="hub-donate-btn">
        <span class="donate-heart-circle">💛</span>
        <div class="grow">
          <div style="font-size:15.5px;font-weight:800;">${t("hub_donate_title", state.lang)}</div>
          <div style="font-size:11.5px;color:#D6E3F8;">${t("hub_donate_sub", state.lang)}</div>
          <div style="font-size:10px;color:#F5D061;font-weight:700;margin-top:2px;">M-Pesa • Orange • Airtel • MoMo • Visa</div>
        </div>
        <span class="donate-cta-pill">${t("hub_donate_cta", state.lang)} ›</span>
      </button>
    </div>
  `;

  bindSabbathBanner(state.lang, () => openOneVoice27Modal(state.lang, openModal, closeModal));

  const qfBox = document.getElementById("qf-box");
  const btnNum = document.getElementById("qf-btn-num");
  const btnAbc = document.getElementById("qf-btn-abc");
  const keypadPanel = document.getElementById("qf-keypad-panel");
  const dualReadout = document.getElementById("qf-dual-readout");
  const textInput = document.getElementById("qf-text-input");
  const clearTextBtn = document.getElementById("qf-clear-text");
  const textResults = document.getElementById("qf-text-results");

  const renderDualReadout = () => {
    const m = matchDualBookNumber(state.hymns, numInput);
    let html = `
      <div class="row" style="gap:10px;">
        <span class="dual-digits">${numInput || "---"}</span>
        <span style="font-size:11.5px;color:#C8D7EE;">${numInput ? "Kitabu Kikuu & Kitabu Kidogo" : t("hub_quick_search_hint", state.lang)}</span>
      </div>`;
    if (numInput) {
      if (!m.hasAny) {
        html += `<div style="margin-top:6px;font-size:12.5px;color:#FCA5A5;">${t("hub_keypad_no_match", state.lang)}</div>`;
      } else {
        if (m.kikuuExact) {
          const h = m.kikuuExact;
          html += `
            <div class="dual-match-row" data-open-h="${h.id}">
              <div class="grow">
                <span class="book-badge kikuu">Kikuu N° ${h.id}</span>
                ${h.kitabuKidogoId && String(h.kitabuKidogoId) !== "-1" ? `<span style="font-size:10.5px;color:#C8D7EE;margin-left:6px;">Kidogo ${h.kitabuKidogoId}</span>` : ""}
                <div style="font-weight:700;font-size:14px;margin-top:3px;">${escapeHtml(h.title)}</div>
              </div>
              <span class="open-hymn-btn">▶ ${t("hub_keypad_open_hymn", state.lang)}</span>
            </div>`;
        }
        for (const h of m.kidogoMatches) {
          html += `
            <div class="dual-match-row" data-open-h="${h.id}">
              <div class="grow">
                <span class="book-badge kidogo">Kidogo N° ${escapeHtml(h.kitabuKidogoId)}</span>
                <span style="font-size:10.5px;color:#C8D7EE;margin-left:6px;">Kikuu N° ${h.id}</span>
                <div style="font-weight:700;font-size:14px;margin-top:3px;">${escapeHtml(h.title)}</div>
              </div>
              <span class="open-hymn-btn">▶ ${t("hub_keypad_open_hymn", state.lang)}</span>
            </div>`;
        }
      }
    }
    dualReadout.innerHTML = html;
    dualReadout.querySelectorAll("[data-open-h]").forEach((el) => {
      el.onclick = () => navigate(`#/hymn/${el.dataset.openH}`);
    });
  };

  const renderTextResults = () => {
    const q = textQuery.trim();
    clearTextBtn.classList.toggle("hidden", !q);
    if (!q) { textResults.classList.add("hidden"); return; }
    const hits = state.hymns
      .map((h) => matchHymn(h, q))
      .filter(Boolean)
      .sort((a, b) => a.rank - b.rank || a.hymn.id - b.hymn.id)
      .slice(0, 12);
    textResults.classList.remove("hidden");
    if (!hits.length) {
      textResults.innerHTML = `<div style="padding:8px;font-size:13px;color:var(--on-surface-variant);">${t("hub_keypad_no_match", state.lang)}</div>`;
      return;
    }
    textResults.innerHTML = hits.map((m) => `
      <button class="qf-result-item" data-open-h="${m.hymn.id}">
        <span class="qf-num-pill">${m.hymn.id}</span>
        <div class="grow" style="min-width:0;">
          <div style="font-size:13.5px;font-weight:700;display:flex;align-items:center;gap:6px;">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(m.hymn.title)}</span>
            ${m.hymn.kitabuKidogoId && String(m.hymn.kitabuKidogoId) !== "-1" ? `<span class="book-badge kidogo" style="font-size:9.5px;padding:1px 5px;">Kidogo ${escapeHtml(m.hymn.kitabuKidogoId)}</span>` : ""}
          </div>
          ${m.snippet ? `<div style="font-size:11.5px;color:var(--primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">« ${escapeHtml(m.snippet)} »</div>` : ""}
        </div>
        <span>›</span>
      </button>`).join("") +
      `<button class="btn btn-soft btn-block" id="qf-see-all" style="font-size:12.5px;">${t("hub_keypad_see_all", state.lang)} →</button>`;
    textResults.querySelectorAll("[data-open-h]").forEach((el) => {
      el.onclick = () => navigate(`#/hymn/${el.dataset.openH}`);
    });
    document.getElementById("qf-see-all")?.addEventListener("click", () => navigate(`#/hymns?q=${encodeURIComponent(q)}`));
  };

  const setFinderMode = (next) => {
    finderMode = finderMode === next ? "NONE" : next;
    qfBox.classList.toggle("active", finderMode !== "NONE");
    btnNum.classList.toggle("selected", finderMode === "NUMERIC");
    btnAbc.classList.toggle("selected", finderMode === "TEXT");
    keypadPanel.classList.toggle("hidden", finderMode !== "NUMERIC");
    if (finderMode === "NUMERIC") { renderDualReadout(); textResults.classList.add("hidden"); }
    if (finderMode === "TEXT") { textInput.focus(); renderTextResults(); }
  };

  btnNum.onclick = () => setFinderMode("NUMERIC");
  btnAbc.onclick = () => setFinderMode("TEXT");
  textInput.onfocus = () => {
    if (finderMode !== "TEXT") {
      finderMode = "TEXT";
      qfBox.classList.add("active");
      btnNum.classList.remove("selected");
      btnAbc.classList.add("selected");
      keypadPanel.classList.add("hidden");
    }
  };
  textInput.oninput = (e) => { textQuery = e.target.value; renderTextResults(); };
  clearTextBtn.onclick = () => { textQuery = ""; textInput.value = ""; renderTextResults(); textInput.focus(); };

  keypadPanel.querySelectorAll("[data-key]").forEach((btn) => {
    btn.onclick = () => {
      const k = btn.dataset.key;
      if (k === "C") numInput = "";
      else if (k === "BACK") numInput = numInput.slice(0, -1);
      else if (numInput.length < 4) numInput += k;
      renderDualReadout();
    };
  });

  mainEl.querySelectorAll("[data-go]").forEach((btn) => {
    btn.onclick = () => navigate(btn.dataset.go);
  });
  document.getElementById("hub-donate-btn")?.addEventListener("click", () => openDonationModal(state.lang, openModal, closeModal, showToast));
  document.getElementById("hub-install-btn")?.addEventListener("click", triggerInstall);
}

/* =========================================================================
   2. HYMNAL CATALOG (Exact parity with Android HomeScreen.kt)
   ========================================================================= */
function renderHymnalCatalog(initialQuery = "") {
  let query = initialQuery;
  let sortOrder = "NUMERIC";
  let selectedTheme = null;

  const openThemesSheet = () => {
    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>🎨 ${t("themes_select", state.lang)}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack" style="gap:6px;">
          ${selectedTheme ? `<button class="btn btn-outline btn-block" id="theme-clear-btn">✕ Afficher tous les chants</button>` : ""}
          ${state.collections.map((c, i) => `
            <button class="settings-tile" data-tidx="${i}">
              <span class="grow" style="font-weight:600;">${escapeHtml(c.title)}</span>
              <span class="book-badge kikuu">${c.hymnIds.length}</span>
            </button>`).join("")}
        </div>
      </div>
    `);
    document.getElementById("theme-clear-btn")?.addEventListener("click", () => { selectedTheme = null; closeModal(); drawList(); });
    document.querySelectorAll("[data-tidx]").forEach((btn) => {
      btn.onclick = () => { selectedTheme = state.collections[Number(btn.dataset.tidx)]; closeModal(); drawList(); };
    });
  };

  setHeader(t("app_title", state.lang), "Kitabu Kidogo & Kitabu Kikuu", [
    { label: t("themes_btn", state.lang), className: "topbar-pill-btn", onClick: openThemesSheet },
    { label: "⇅", title: t("sort_desc", state.lang), onClick: () => { sortOrder = sortOrder === "NUMERIC" ? "ALPHA" : "NUMERIC"; drawList(); } },
    { label: "☰", title: "Menu", onClick: openDrawer },
  ], () => navigate("#/"));

  mainEl.innerHTML = `
    <div class="stack" style="gap:8px;">
      ${renderSabbathBannerHtml(state.lang)}
      <div class="qf-input-wrap" style="height:44px;background:var(--surface);">
        <span>🔍</span>
        <input type="text" id="cat-search" class="qf-input" placeholder="${t("search_placeholder", state.lang)}" value="${escapeHtml(query)}" />
        <button id="cat-clear" class="${query ? "" : "hidden"}">✕</button>
      </div>
      <div id="cat-theme-pill"></div>
      <div class="dual-headers">
        <div class="dual-header-pill kidogo">KITABU KIDOGO</div>
        <div class="dual-header-pill kikuu">KITABU KIKUU</div>
      </div>
      <div class="dual-rows" id="cat-rows"></div>
    </div>
  `;

  bindSabbathBanner(state.lang, () => openOneVoice27Modal(state.lang, openModal, closeModal));

  const searchEl = document.getElementById("cat-search");
  const clearEl = document.getElementById("cat-clear");
  const rowsEl = document.getElementById("cat-rows");
  const themePillEl = document.getElementById("cat-theme-pill");

  const drawList = () => {
    clearEl.classList.toggle("hidden", !query);
    themePillEl.innerHTML = selectedTheme
      ? `<button class="chip selected" id="remove-theme-chip">${escapeHtml(selectedTheme.title)} ✕</button>`
      : "";
    document.getElementById("remove-theme-chip")?.addEventListener("click", () => { selectedTheme = null; drawList(); });

    const q = query.trim();
    const themeSet = selectedTheme ? new Set(selectedTheme.hymnIds) : null;

    const kidogo = state.hymns
      .filter((h) => h.kitabuKidogoId && String(h.kitabuKidogoId) !== "-1" && (!themeSet || themeSet.has(h.id)))
      .map((h) => matchHymn(h, q, true))
      .filter(Boolean)
      .sort((a, b) => {
        if (sortOrder === "ALPHA" && !q) return a.hymn.title.localeCompare(b.hymn.title);
        return a.rank - b.rank || (sortOrder === "ALPHA" ? a.hymn.title.localeCompare(b.hymn.title) : parseKidogoId(a.hymn.kitabuKidogoId) - parseKidogoId(b.hymn.kitabuKidogoId));
      });

    const kikuu = state.hymns
      .filter((h) => !themeSet || themeSet.has(h.id))
      .map((h) => matchHymn(h, q, false))
      .filter(Boolean)
      .sort((a, b) => {
        if (sortOrder === "ALPHA" && !q) return a.hymn.title.localeCompare(b.hymn.title);
        return a.rank - b.rank || (sortOrder === "ALPHA" ? a.hymn.title.localeCompare(b.hymn.title) : a.hymn.id - b.hymn.id);
      });

    const maxLen = Math.max(kidogo.length, kikuu.length);
    const out = [];
    for (let i = 0; i < maxLen; i++) {
      const kd = kidogo[i];
      const kk = kikuu[i];
      out.push(`
        <div class="dual-row">
          ${kd ? `
            <button class="hymn-item-card kidogo" data-open-h="${kd.hymn.id}">
              <span class="hymn-num-box kidogo">${escapeHtml(kd.hymn.kitabuKidogoId)}</span>
              <div class="grow" style="min-width:0;">
                <div class="hymn-item-title">${escapeHtml(kd.hymn.title)}</div>
                ${(kd.snippet || kd.hymn.englishTitle) ? `<div class="hymn-item-sub">${escapeHtml(kd.snippet || kd.hymn.englishTitle)}</div>` : ""}
              </div>
            </button>` : `<div></div>`}
          ${kk ? `
            <button class="hymn-item-card kikuu" data-open-h="${kk.hymn.id}">
              <span class="hymn-num-box kikuu">${kk.hymn.id}</span>
              <div class="grow" style="min-width:0;">
                <div class="hymn-item-title">${escapeHtml(kk.hymn.title)}</div>
                ${(kk.snippet || kk.hymn.englishTitle) ? `<div class="hymn-item-sub">${escapeHtml(kk.snippet || kk.hymn.englishTitle)}</div>` : ""}
              </div>
            </button>` : `<div></div>`}
        </div>
      `);
    }
    rowsEl.innerHTML = out.join("");
    rowsEl.querySelectorAll("[data-open-h]").forEach((btn) => {
      btn.onclick = () => navigate(`#/hymn/${btn.dataset.openH}`);
    });
  };

  searchEl.oninput = (e) => { query = e.target.value; drawList(); };
  clearEl.onclick = () => { query = ""; searchEl.value = ""; drawList(); searchEl.focus(); };
  drawList();
}

/* =========================================================================
   3. HYMN READER (Exact parity with Android HymnDetailScreen.kt + TV Mode)
   ========================================================================= */
function renderHymnReader(hymnId) {
  const idx = state.hymns.findIndex((h) => h.id === hymnId);
  const hymn = idx >= 0 ? state.hymns[idx] : state.hymns[0];
  if (!hymn) return;

  StatsStore.recordHymnRead(hymn.id);
  let zoom = 1.0;
  let isFav = StatsStore.getFavorites().has(hymn.id);
  const hasAudio = state.audioIds.has(hymn.id);
  const hasPdf = hymn.id >= 1 && hymn.id <= 405;
  const prevHymn = idx > 0 ? state.hymns[idx - 1] : null;
  const nextHymn = idx < state.hymns.length - 1 ? state.hymns[idx + 1] : null;

  const openSheetMusic = () => {
    openPdfModal({
      title: `${t("sheet_music", state.lang)} — № ${hymn.id} ${hymn.title}`,
      url: `./assets/pdf/${hymn.id}.pdf`,
      downloadUrl: `./assets/pdf/${hymn.id}.pdf`,
      lang: state.lang,
      hasPrevItem: Boolean(prevHymn && prevHymn.id >= 1 && prevHymn.id <= 405),
      hasNextItem: Boolean(nextHymn && nextHymn.id >= 1 && nextHymn.id <= 405),
      onPrevItem: () => navigate(`#/hymn/${prevHymn.id}`),
      onNextItem: () => navigate(`#/hymn/${nextHymn.id}`),
      openModal,
      closeModal,
    });
  };

  const openQuickSearch = () => {
    openModal(`
      <div class="modal-dialog wide">
        <div class="modal-header">
          <h2>🔍 ${t("quick_search", state.lang)}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack">
          <input type="text" id="qs-input" class="text-input" placeholder="${t("search_placeholder", state.lang)}" autofocus />
          <div class="dual-headers">
            <div class="dual-header-pill kidogo">KITABU KIDOGO</div>
            <div class="dual-header-pill kikuu">KITABU KIKUU</div>
          </div>
          <div id="qs-rows" class="dual-rows" style="max-height:52vh;overflow-y:auto;"></div>
        </div>
      </div>
    `);
    const inp = document.getElementById("qs-input");
    const rows = document.getElementById("qs-rows");
    const draw = () => {
      const q = inp.value.trim();
      const kd = state.hymns.filter((h) => h.kitabuKidogoId && String(h.kitabuKidogoId) !== "-1").map((h) => matchHymn(h, q, true)).filter(Boolean).sort((a, b) => a.rank - b.rank || parseKidogoId(a.hymn.kitabuKidogoId) - parseKidogoId(b.hymn.kitabuKidogoId)).slice(0, 30);
      const kk = state.hymns.map((h) => matchHymn(h, q, false)).filter(Boolean).sort((a, b) => a.rank - b.rank || a.hymn.id - b.hymn.id).slice(0, 30);
      const max = Math.max(kd.length, kk.length);
      let html = "";
      for (let i = 0; i < max; i++) {
        html += `<div class="dual-row">
          ${kd[i] ? `<button class="hymn-item-card kidogo" data-open-h="${kd[i].hymn.id}"><span class="hymn-num-box kidogo">${escapeHtml(kd[i].hymn.kitabuKidogoId)}</span><div class="grow"><div class="hymn-item-title">${escapeHtml(kd[i].hymn.title)}</div></div></button>` : `<div></div>`}
          ${kk[i] ? `<button class="hymn-item-card kikuu" data-open-h="${kk[i].hymn.id}"><span class="hymn-num-box kikuu">${kk[i].hymn.id}</span><div class="grow"><div class="hymn-item-title">${escapeHtml(kk[i].hymn.title)}</div></div></button>` : `<div></div>`}
        </div>`;
      }
      rows.innerHTML = html;
      rows.querySelectorAll("[data-open-h]").forEach((b) => {
        b.onclick = () => { closeModal(); navigate(`#/hymn/${b.dataset.openH}`); };
      });
    };
    inp.oninput = draw;
    draw();
  };

  const toggleTvProjection = () => {
    state.tvMode = !state.tvMode;
    document.body.classList.toggle("tv-projection", state.tvMode);
    if (state.tvMode) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      const fab = document.createElement("button");
      fab.className = "tv-exit-fab";
      fab.textContent = `✕ ${t("tv_exit", state.lang)}`;
      fab.onclick = toggleTvProjection;
      document.body.appendChild(fab);
    } else {
      document.querySelector(".tv-exit-fab")?.remove();
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    }
  };

  setHeader(tf("hymn_number", state.lang, hymn.id), hymn.title, [
    ...(hasPdf ? [{ label: "🎵", title: t("sheet_music", state.lang), onClick: openSheetMusic }] : []),
    { label: "🔍", title: t("quick_search", state.lang), onClick: openQuickSearch },
    { label: "📺", title: t("tv_projection", state.lang), onClick: toggleTvProjection },
  ], () => navigate("#/hymns"));

  // Append Zoom Pill to topbar
  const zp = document.createElement("div");
  zp.className = "zoom-pill";
  zp.innerHTML = `<button id="hz-out" aria-label="Zoom out">−</button><span id="hz-lbl">100%</span><button id="hz-in" aria-label="Zoom in">+</button>`;
  topbarActions.appendChild(zp);

  const metaParts = [];
  if (hymn.musicalKey && hymn.musicalKey !== "None") metaParts.push(`Key: ${hymn.musicalKey}`);
  if (hymn.kitabuKidogoId && String(hymn.kitabuKidogoId) !== "-1") metaParts.push(`Kitabu kidogo: ${hymn.kitabuKidogoId}`);

  mainEl.innerHTML = `
    <div class="hymn-reader" id="hymn-reader">
      <h2 class="hymn-title">${escapeHtml(hymn.title)}</h2>
      ${hymn.englishTitle ? `<p class="hymn-eng-title">${escapeHtml(hymn.englishTitle)}</p>` : ""}
      ${metaParts.length ? `<div class="hymn-meta">${escapeHtml(metaParts.join("  |  "))}</div>` : ""}

      <div id="hymn-verses" style="width:100%;">
        ${(hymn.verses || []).map((v) => `
          <div class="verse-card ${v.isChorus ? "chorus" : ""}">
            <span class="verse-badge">${v.isChorus ? t("chorus_label", state.lang) : v.id}</span>
            <div class="verse-text">${escapeHtml(v.text)}</div>
          </div>`).join("")}
      </div>

      ${hymn.author ? `<div class="hymn-author">${escapeHtml(hymn.author)}</div>` : ""}

      ${hasAudio ? `
        <div style="width:100%;margin-top:12px;" id="audio-slot">
          <button class="btn btn-soft btn-block" id="btn-open-audio">🎵 ${t("audio_listen", state.lang)}</button>
          <div class="audio-panel hidden" id="audio-panel">
            <button class="icon-btn" id="au-play" style="width:36px;height:36px;">▶</button>
            <button class="icon-btn" id="au-stop" style="width:36px;height:36px;">⏹</button>
            <input type="range" class="audio-slider" id="au-seek" min="0" max="100" value="0" />
            <span class="audio-time" id="au-time">00:00/00:00</span>
            <button class="icon-btn" id="au-close" style="width:30px;height:30px;font-size:14px;">✕</button>
          </div>
        </div>` : ""}

      <div class="hymn-nav-strip">
        ${prevHymn ? `<button class="btn btn-outline" data-go-h="${prevHymn.id}">◀ № ${prevHymn.id}</button>` : `<span></span>`}
        ${nextHymn ? `<button class="btn btn-outline" data-go-h="${nextHymn.id}">№ ${nextHymn.id} ▶</button>` : `<span></span>`}
      </div>

      <div class="hymn-action-bar">
        <button class="hymn-sq-btn" id="ha-theme" title="Theme">${isDarkActive() ? "☀️" : "🌙"}</button>
        <button class="hymn-sq-btn wa" id="ha-share" title="WhatsApp">📤</button>
        <button class="hymn-donate-btn" id="ha-donate">💛 ${t("support_short", state.lang)}</button>
        <button class="hymn-sq-btn fav ${isFav ? "is-fav" : ""}" id="ha-fav" title="${t("favorite_desc", state.lang)}">${isFav ? "❤️" : "🤍"}</button>
      </div>
    </div>
  `;

  const applyZoom = () => {
    const base = Settings.getFontSize();
    document.querySelectorAll(".verse-text").forEach((el) => {
      if (!state.tvMode) el.style.fontSize = `${Math.round(base * zoom)}px`;
    });
    const lbl = document.getElementById("hz-lbl");
    if (lbl) lbl.textContent = `${Math.round(zoom * 100)}%`;
  };
  document.getElementById("hz-in").onclick = () => { zoom = Math.min(2.6, zoom + 0.1); applyZoom(); };
  document.getElementById("hz-out").onclick = () => { zoom = Math.max(0.6, zoom - 0.1); applyZoom(); };

  mainEl.querySelectorAll("[data-go-h]").forEach((b) => {
    b.onclick = () => navigate(`#/hymn/${b.dataset.goH}`);
  });

  // Audio player
  if (hasAudio) {
    const openBtn = document.getElementById("btn-open-audio");
    const panel = document.getElementById("audio-panel");
    const playBtn = document.getElementById("au-play");
    const stopBtn = document.getElementById("au-stop");
    const seekEl = document.getElementById("au-seek");
    const timeEl = document.getElementById("au-time");
    const closeBtn = document.getElementById("au-close");

    const fmt = (sec) => {
      const s = Math.floor(sec || 0);
      return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    };

    const audio = new Audio(`./assets/audio/a${hymn.id}.m4a`);
    audio.preload = "metadata";
    state.currentAudioEl = audio;

    audio.addEventListener("loadedmetadata", () => {
      seekEl.max = String(Math.floor(audio.duration || 100));
      timeEl.textContent = `00:00/${fmt(audio.duration)}`;
    });
    audio.addEventListener("timeupdate", () => {
      seekEl.value = String(Math.floor(audio.currentTime || 0));
      timeEl.textContent = `${fmt(audio.currentTime)}/${fmt(audio.duration)}`;
    });
    audio.addEventListener("play", () => { playBtn.textContent = "⏸"; });
    audio.addEventListener("pause", () => { playBtn.textContent = "▶"; });
    audio.addEventListener("ended", () => { playBtn.textContent = "▶"; audio.currentTime = 0; });

    openBtn.onclick = () => {
      openBtn.classList.add("hidden");
      panel.classList.remove("hidden");
      audio.play().catch(() => showToast("Appuyez sur ▶ pour démarrer"));
    };
    playBtn.onclick = () => { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); };
    stopBtn.onclick = () => { audio.pause(); audio.currentTime = 0; };
    seekEl.oninput = () => { audio.currentTime = Number(seekEl.value); };
    closeBtn.onclick = () => { audio.pause(); panel.classList.add("hidden"); openBtn.classList.remove("hidden"); };
  }

  // Bottom controls
  document.getElementById("ha-theme").onclick = () => {
    state.themeMode = isDarkActive() ? "light" : "dark";
    Settings.setTheme(state.themeMode);
    applyAppearance();
    document.getElementById("ha-theme").textContent = isDarkActive() ? "☀️" : "🌙";
  };

  document.getElementById("ha-fav").onclick = () => {
    isFav = StatsStore.toggleFavorite(hymn.id);
    const b = document.getElementById("ha-fav");
    b.textContent = isFav ? "❤️" : "🤍";
    b.classList.toggle("is-fav", isFav);
  };

  document.getElementById("ha-donate").onclick = () => openDonationModal(state.lang, openModal, closeModal, showToast);

  document.getElementById("ha-share").onclick = () => {
    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>📤 ${t("share", state.lang)} — № ${hymn.id}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack">
          <button class="settings-tile" id="sh-poster" style="border-color:var(--primary);">
            <span style="font-size:26px;">🖼️</span>
            <div class="grow">
              <div style="font-weight:800;color:var(--primary);">${t("share_poster_title", state.lang)}</div>
              <div style="font-size:12px;color:var(--on-surface-variant);">${t("share_poster_sub", state.lang)}</div>
            </div>
          </button>
          <button class="settings-tile" id="sh-text" style="background:var(--primary);color:var(--on-primary);border:none;">
            <span style="font-size:26px;">📝</span>
            <div class="grow">
              <div style="font-weight:800;">${t("share_text_title", state.lang)}</div>
              <div style="font-size:12px;opacity:0.85;">${t("share_text_sub", state.lang)}</div>
            </div>
          </button>
        </div>
      </div>
    `);
    document.getElementById("sh-poster").onclick = async () => {
      closeModal();
      showToast("Génération de l'affiche HD…");
      const blob = await generateHymnPosterBlob(hymn, state.lang);
      if (!blob) return;
      const file = new File([blob], `Nyimbo_za_Kristo_${hymn.id}.png`, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: hymn.title, text: `🎶 ${hymn.title} — Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato` }).catch(() => {});
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Nyimbo_za_Kristo_${hymn.id}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        showToast("Affiche HD enregistrée !");
      }
    };
    document.getElementById("sh-text").onclick = () => {
      closeModal();
      const txt = buildHymnShareText(hymn, state.lang);
      if (navigator.share) {
        navigator.share({ title: hymn.title, text: txt }).catch(() => {});
      } else {
        navigator.clipboard?.writeText(txt).catch(() => {});
        window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
        showToast(t("copied", state.lang));
      }
    };
  };
}

/* =========================================================================
   4. SETTINGS SCREEN (Stats, Favorites, Appearance, Languages, Offline, About)
   ========================================================================= */
function renderSettings(section = null) {
  const titleMap = {
    STATS: t("section_stats", state.lang),
    FAVORITES: t("favorites_title", state.lang),
    APPEARANCE: t("section_appearance", state.lang),
    LANGUAGE: t("section_languages", state.lang),
    OFFLINE: t("section_offline", state.lang),
    ABOUT: t("section_about", state.lang),
  };
  setHeader(titleMap[section] || t("settings_title", state.lang), "", [], () => {
    if (section) navigate("#/settings");
    else navigate("#/");
  });

  if (!section) {
    mainEl.innerHTML = `
      <div class="stack">
        <button class="settings-tile" data-sec="STATS"><span class="drawer-badge" style="background:rgba(22,58,107,0.14);color:var(--primary);">📊</span><div class="grow"><strong>${t("section_stats", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("stats_subtitle_full", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" data-sec="FAVORITES"><span class="drawer-badge" style="background:rgba(220,38,38,0.14);color:#DC2626;">❤️</span><div class="grow"><strong>${t("favorites_title", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("favorites_subtitle", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" data-sec="APPEARANCE"><span class="drawer-badge" style="background:rgba(124,58,237,0.14);color:#7C3AED;">🎨</span><div class="grow"><strong>${t("section_appearance", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("theme_title", state.lang)}, ${t("font_size_title", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" data-sec="LANGUAGE"><span class="drawer-badge" style="background:rgba(15,118,110,0.14);color:#0F766E;">🌐</span><div class="grow"><strong>${t("section_languages", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("choose_language", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" data-sec="OFFLINE"><span class="drawer-badge" style="background:rgba(27,107,58,0.14);color:#1B6B3A;">⬇</span><div class="grow"><strong>${t("section_offline", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${tf("offline_subtitle", state.lang, state.cacheStats.audioCached, state.audioIdList.length, state.cacheStats.pdfCached, state.pdfIdList.length)}</div></div><span>›</span></button>
        <button class="settings-tile" id="set-share-btn"><span class="drawer-badge" style="background:rgba(21,128,61,0.14);color:#16A34A;">🔗</span><div class="grow"><strong>${t("share_app_title", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("share_app_subtitle", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" id="set-install-btn"><span class="drawer-badge" style="background:rgba(232,193,90,0.22);color:#B88416;">📲</span><div class="grow"><strong>${t("install_title", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("install_subtitle", state.lang)}</div></div><span>›</span></button>
        <button class="settings-tile" data-sec="ABOUT"><span class="drawer-badge" style="background:rgba(180,83,9,0.14);color:#D97706;">ℹ</span><div class="grow"><strong>${t("section_about", state.lang)}</strong><div style="font-size:12px;color:var(--on-surface-variant);">${t("about_title", state.lang)}</div></div><span>›</span></button>
      </div>
    `;
    mainEl.querySelectorAll("[data-sec]").forEach((b) => { b.onclick = () => navigate(`#/settings/${b.dataset.sec}`); });
    document.getElementById("set-share-btn").onclick = shareApp;
    document.getElementById("set-install-btn").onclick = triggerInstall;
    return;
  }

  if (section === "STATS") {
    const s = StatsStore.getSummary(state.hymns);
    const pct = s.totalCatalog ? Math.round((s.uniqueRead / s.totalCatalog) * 100) : 0;
    const top5 = s.topHymns.slice(0, 5);
    const maxCnt = Math.max(1, ...top5.map((x) => x.playCount));
    mainEl.innerHTML = `
      <div class="stack">
        <div class="stats-hero row-between">
          <div>
            <div style="font-size:12px;color:#F5E6B3;font-weight:700;">${t("stats_overview_title", state.lang)}</div>
            <div style="font-size:26px;font-weight:800;margin:4px 0;">${tf("stats_hero_reads", state.lang, s.totalReads)}</div>
            <div style="font-size:12.5px;color:#C8D2DF;">${tf("stats_streak_label", state.lang, s.streakDays)}</div>
          </div>
          <div style="font-size:36px;">🔥</div>
        </div>
        <div class="kpi-grid">
          <div class="kpi-card"><div>🎵</div><div class="kpi-val">${s.uniqueRead} / ${s.totalCatalog}</div><div class="kpi-label">${t("stats_discovered", state.lang)}</div><div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div></div>
          <div class="kpi-card"><div>❤️</div><div class="kpi-val">${s.favoritesCount}</div><div class="kpi-label">${t("favorites_title", state.lang)}</div></div>
          <div class="kpi-card"><div>📖</div><div class="kpi-val">${s.ssDaysCount}</div><div class="kpi-label">${t("stats_ss_days", state.lang)}</div></div>
          <div class="kpi-card"><div>✏️</div><div class="kpi-val">${s.highlightsCount + s.notesCount}</div><div class="kpi-label">${t("stats_annotations", state.lang)}</div></div>
        </div>
        <div class="card stack" style="gap:8px;">
          <strong style="color:var(--primary);">${t("stats_study_section", state.lang)}</strong>
          <div class="row-between"><span>${t("stats_ss_days_label", state.lang)}</span><strong>${s.ssDaysCount}</strong></div>
          <div class="row-between"><span>${t("stats_ss_offline", state.lang)}</span><strong id="st-ss-off">…</strong></div>
          <div class="row-between"><span>${t("stats_ss_highlights", state.lang)}</span><strong>${s.highlightsCount}</strong></div>
          <div class="row-between"><span>${t("stats_ss_notes", state.lang)}</span><strong>${s.notesCount}</strong></div>
          <div class="row-between"><span>${t("stats_ss_audio", state.lang)}</span><strong>${s.ssAudioCount}</strong></div>
          <div class="row-between"><span>${t("stats_ppt_viewed", state.lang)}</span><strong>${s.pptViewedCount}</strong></div>
        </div>
        <div class="card">
          <strong style="color:var(--primary);">${t("top_hymns_chart", state.lang)}</strong>
          ${top5.length ? `
            <div class="bar-chart">
              ${top5.map((x) => `
                <div class="bar-col" data-open-h="${x.id}">
                  <span style="font-size:11.5px;font-weight:700;color:var(--primary);">${x.playCount}</span>
                  <div class="bar-fill" style="height:${Math.max(10, Math.round((x.playCount / maxCnt) * 140))}px;"></div>
                  <span style="font-size:11px;font-weight:800;margin-top:4px;">N°${x.id}</span>
                </div>`).join("")}
            </div>
          ` : `<p style="color:var(--on-surface-variant);text-align:center;">${t("no_stats", state.lang)}</p>`}
        </div>
      </div>
    `;
    countCachedSsLessons().then((c) => { const el = document.getElementById("st-ss-off"); if (el) el.textContent = String(c); });
    mainEl.querySelectorAll("[data-open-h]").forEach((b) => { b.onclick = () => navigate(`#/hymn/${b.dataset.openH}`); });
    return;
  }

  if (section === "FAVORITES") {
    const favs = StatsStore.getFavorites();
    const list = state.hymns.filter((h) => favs.has(h.id));
    if (!list.length) {
      mainEl.innerHTML = `<div class="card" style="text-align:center;padding:36px;"><div style="font-size:40px;">🤍</div><p>${t("no_favorites", state.lang)}</p></div>`;
      return;
    }
    mainEl.innerHTML = `<div class="stack">${list.map((h) => `
      <button class="settings-tile" data-open-h="${h.id}">
        <span class="hymn-num-box kikuu">${h.id}</span>
        <div class="grow"><strong>${escapeHtml(h.title)}</strong></div>
        <span style="color:#DC2626;">❤️</span>
      </button>`).join("")}</div>`;
    mainEl.querySelectorAll("[data-open-h]").forEach((b) => { b.onclick = () => navigate(`#/hymn/${b.dataset.openH}`); });
    return;
  }

  if (section === "APPEARANCE") {
    const curFont = Settings.getFontFamily();
    const curSize = Settings.getFontSize();
    const curBold = Settings.getTextBold();
    const curItalic = Settings.getTextItalic();
    mainEl.innerHTML = `
      <div class="stack">
        <div class="card stack">
          <strong style="color:var(--primary);">${t("theme_title", state.lang)}</strong>
          <div class="row">
            ${[["light", "theme_light"], ["dark", "theme_dark"], ["system", "theme_system"]].map(([k, lk]) =>
              `<button class="btn ${state.themeMode === k ? "btn-primary" : "btn-outline"} grow" data-theme-pick="${k}">${t(lk, state.lang)}</button>`
            ).join("")}
          </div>
        </div>
        <div class="card stack">
          <strong style="color:var(--primary);">${t("font_size_title", state.lang)}</strong>
          <div class="row">
            ${[[16, "font_size_small"], [20, "font_size_medium"], [24, "font_size_large"], [28, "font_size_xlarge"]].map(([sz, lk]) =>
              `<button class="btn ${curSize === sz ? "btn-primary" : "btn-outline"} grow" data-size-pick="${sz}" style="font-size:12px;padding:8px 4px;">${t(lk, state.lang)}</button>`
            ).join("")}
          </div>
        </div>
        <div class="card stack">
          <strong style="color:var(--primary);">${t("text_style_title", state.lang)}</strong>
          <label class="row-between"><span>${t("text_bold_title", state.lang)}</span><input type="checkbox" id="ap-bold" ${curBold ? "checked" : ""} /></label>
          <label class="row-between"><span>${t("text_italic_title", state.lang)}</span><input type="checkbox" id="ap-italic" ${curItalic ? "checked" : ""} /></label>
        </div>
        <div class="card stack">
          <strong style="color:var(--primary);">${t("typography_title", state.lang)}</strong>
          ${["Roboto", "Serif", "Cursive", "Monospace", "Playfair Display", "Outfit"].map((f) =>
            `<button class="settings-tile" data-font-pick="${f}" style="${curFont === f ? "border-color:var(--primary);background:var(--primary-container);" : ""}"><span class="grow">${f}</span>${curFont === f ? "✓" : ""}</button>`
          ).join("")}
        </div>
      </div>
    `;
    mainEl.querySelectorAll("[data-theme-pick]").forEach((b) => { b.onclick = () => { state.themeMode = b.dataset.themePick; Settings.setTheme(state.themeMode); applyAppearance(); renderSettings("APPEARANCE"); }; });
    mainEl.querySelectorAll("[data-size-pick]").forEach((b) => { b.onclick = () => { Settings.setFontSize(Number(b.dataset.sizePick)); applyAppearance(); renderSettings("APPEARANCE"); }; });
    document.getElementById("ap-bold").onchange = (e) => { Settings.setTextBold(e.target.checked); applyAppearance(); };
    document.getElementById("ap-italic").onchange = (e) => { Settings.setTextItalic(e.target.checked); applyAppearance(); };
    mainEl.querySelectorAll("[data-font-pick]").forEach((b) => { b.onclick = () => { Settings.setFontFamily(b.dataset.fontPick); applyAppearance(); renderSettings("APPEARANCE"); }; });
    return;
  }

  if (section === "LANGUAGE") {
    mainEl.innerHTML = `<div class="card stack">
      <strong style="color:var(--primary);">${t("choose_language", state.lang)}</strong>
      ${[["fr", "Français"], ["sw", "Kiswahili"], ["rw", "Kinyarwanda"], ["en", "English"]].map(([code, lbl]) => `
        <button class="settings-tile" data-lang-pick="${code}" style="${state.lang === code ? "border-color:var(--primary);background:var(--primary-container);" : ""}">
          <strong class="grow">${lbl}</strong>${state.lang === code ? "✓" : ""}
        </button>`).join("")}
    </div>`;
    mainEl.querySelectorAll("[data-lang-pick]").forEach((b) => {
      b.onclick = () => {
        state.lang = b.dataset.langPick;
        Settings.setLang(state.lang);
        document.documentElement.lang = state.lang;
        renderSettings("LANGUAGE");
      };
    });
    return;
  }

  if (section === "OFFLINE") {
    const bp = state.batchProgress;
    const totalMedia = state.audioIdList.length + state.pdfIdList.length;
    const cachedTotal = state.cacheStats.audioCached + state.cacheStats.pdfCached;
    mainEl.innerHTML = `
      <div class="stack">
        <div class="card stack">
          <strong style="color:var(--primary);">${t("section_offline", state.lang)}</strong>
          <p style="margin:0;font-size:13px;color:var(--on-surface-variant);">${t("offline_ios_note", state.lang)}</p>
          <div class="kpi-grid" style="grid-template-columns:1fr 1fr;">
            <div class="kpi-card"><div>🎵</div><div class="kpi-val">${state.cacheStats.audioCached} / ${state.audioIdList.length}</div><div class="kpi-label">Audios (.m4a)</div></div>
            <div class="kpi-card"><div>📄</div><div class="kpi-val">${state.cacheStats.pdfCached} / ${state.pdfIdList.length}</div><div class="kpi-label">Partitions (.pdf)</div></div>
          </div>
          <div class="progress-track" style="height:10px;"><div class="progress-fill" id="off-prog-fill" style="width:${bp ? Math.round((bp.done / Math.max(1, bp.total)) * 100) : Math.round((cachedTotal / Math.max(1, totalMedia)) * 100)}%;"></div></div>
          <div id="off-prog-lbl" style="font-size:12.5px;font-weight:700;">
            ${bp ? tf("offline_downloading", state.lang, bp.done, bp.total) : (cachedTotal >= totalMedia && totalMedia > 0 ? `✓ ${t("offline_ready_badge", state.lang)}` : "")}
          </div>
          ${bp ? `
            <button class="btn btn-danger btn-block" id="off-cancel-btn">${t("cancel", state.lang)}</button>
          ` : `
            <button class="btn btn-primary btn-block" id="off-dl-btn">⬇ ${t("offline_download_all", state.lang)}</button>
            <button class="btn btn-outline btn-block" id="off-clear-btn">🗑 ${t("offline_clear", state.lang)}</button>
          `}
        </div>
      </div>
    `;
    document.getElementById("off-dl-btn")?.addEventListener("click", () => {
      if (!navigator.serviceWorker?.controller) {
        showToast("Service Worker en cours d'activation — réessayez dans 2s");
        return;
      }
      state.batchProgress = { done: 0, total: totalMedia };
      navigator.serviceWorker.controller.postMessage({
        type: "CACHE_ALL_MEDIA",
        audioIds: state.audioIdList,
        pdfIds: state.pdfIdList,
      });
      renderSettings("OFFLINE");
    });
    document.getElementById("off-cancel-btn")?.addEventListener("click", () => {
      navigator.serviceWorker?.controller?.postMessage({ type: "CANCEL_BATCH" });
    });
    document.getElementById("off-clear-btn")?.addEventListener("click", () => {
      navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_MEDIA_CACHE" });
    });
    navigator.serviceWorker?.controller?.postMessage({ type: "GET_CACHE_STATS" });
    return;
  }

  if (section === "ABOUT") {
    const features = t("about_features", state.lang);
    mainEl.innerHTML = `
      <div class="stack">
        <div class="stats-hero row" style="gap:14px;">
          <img src="./assets/images/app_brand_icon.png" alt="Nyimbo za Kristo" style="width:62px;height:62px;border-radius:14px;border:1.5px solid var(--gold);" />
          <div>
            <div style="font-family:var(--font-display);font-size:20px;font-weight:800;">Nyimbo za Kristo</div>
            <div style="font-size:12.5px;color:#FAE8B2;">Kitabu Kikuu &amp; Shule ya Sabato • PWA v1.0.20</div>
            <div style="font-size:11px;color:#C5D0DE;">Kwetu Pazuri Tech</div>
          </div>
        </div>
        <div class="card stack">
          <strong style="color:var(--primary);">${t("about_title", state.lang)}</strong>
          <p style="margin:0;line-height:1.55;">${t("about_intro", state.lang)}</p>
          <ul style="margin:0;padding-left:20px;line-height:1.6;">
            ${(Array.isArray(features) ? features : []).map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
          </ul>
          <p style="margin:0;font-style:italic;color:var(--primary);">${t("about_outro", state.lang)}</p>
        </div>
        <div class="card stack">
          <strong style="color:var(--primary);">${t("developer_title", state.lang)}</strong>
          <p style="margin:0;">${t("developer_text", state.lang)}</p>
          <strong style="color:var(--primary);margin-top:6px;">${t("acknowledgments_title", state.lang)}</strong>
          <p style="margin:0;">${t("acknowledgments_text", state.lang)}</p>
          <div class="row" style="margin-top:8px;">
            <a href="https://wa.me/243847128656" target="_blank" rel="noopener" class="btn btn-wa grow" style="text-decoration:none;">💬 ${t("whatsapp_contact", state.lang)}</a>
            <a href="mailto:irakbud1@gmail.com" class="btn btn-primary grow" style="text-decoration:none;">✉ ${t("email_contact", state.lang)}</a>
          </div>
        </div>
      </div>
    `;
  }
}

/* =========================================================================
   BOOTSTRAP
   ========================================================================= */
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").then(() => {
    navigator.serviceWorker.ready.then((reg) => {
      reg.active?.postMessage({ type: "GET_CACHE_STATS" });
    });
  }).catch(() => {});

  navigator.serviceWorker.addEventListener("message", (event) => {
    const d = event.data || {};
    if (d.type === "CACHE_STATS" || d.type === "CACHE_CLEARED") {
      state.cacheStats = { audioCached: d.audioCached || 0, pdfCached: d.pdfCached || 0, apiCached: d.apiCached || 0 };
      if (d.type === "CACHE_CLEARED") showToast("Cache médias vidé");
      if (location.hash === "#/settings/OFFLINE" || location.hash === "#/settings") renderSettings(location.hash.split("/")[2] || null);
    } else if (d.type === "BATCH_PROGRESS") {
      state.batchProgress = { done: d.done, total: d.total };
      const fill = document.getElementById("off-prog-fill");
      const lbl = document.getElementById("off-prog-lbl");
      if (fill) fill.style.width = `${Math.round((d.done / Math.max(1, d.total)) * 100)}%`;
      if (lbl) lbl.textContent = tf("offline_downloading", state.lang, d.done, d.total);
    } else if (d.type === "BATCH_DONE") {
      state.batchProgress = null;
      state.cacheStats = { audioCached: d.audioCached || 0, pdfCached: d.pdfCached || 0, apiCached: d.apiCached || 0 };
      showToast(d.cancelled ? "Téléchargement annulé" : `✓ ${t("offline_ready_badge", state.lang)}`);
      if (location.hash === "#/settings/OFFLINE") renderSettings("OFFLINE");
    }
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
});

// Keyboard shortcuts for PC & Smart TV remote navigation
window.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select")) return;
  if (e.key === "Escape") {
    if (!modalRoot.classList.contains("hidden")) closeModal();
    else if (!drawerEl.classList.contains("hidden")) closeDrawer();
    else if (state.tvMode) {
      state.tvMode = false;
      document.body.classList.remove("tv-projection");
      document.querySelector(".tv-exit-fab")?.remove();
    }
  } else if (location.hash.startsWith("#/hymn/")) {
    const id = Number(location.hash.split("/")[2]);
    const idx = state.hymns.findIndex((h) => h.id === id);
    if (e.key === "ArrowRight" && idx >= 0 && idx < state.hymns.length - 1) {
      navigate(`#/hymn/${state.hymns[idx + 1].id}`);
    } else if (e.key === "ArrowLeft" && idx > 0) {
      navigate(`#/hymn/${state.hymns[idx - 1].id}`);
    }
  }
});

window.addEventListener("hashchange", router);

async function init() {
  applyAppearance();
  document.documentElement.lang = state.lang;
  try {
    const [dbRes, audioRes, pdfRes] = await Promise.all([
      fetch("./assets/hymns_db.json"),
      fetch("./assets/audio_manifest.json"),
      fetch("./assets/pdf_manifest.json"),
    ]);
    const db = await dbRes.json();
    state.hymns = db.hymns || [];
    state.collections = db.collections || [];
    state.audioIdList = await audioRes.json();
    state.audioIds = new Set(state.audioIdList);
    state.pdfIdList = await pdfRes.json();
  } catch (err) {
    mainEl.innerHTML = `<div class="card" style="text-align:center;padding:30px;">Erreur de chargement des cantiques : ${escapeHtml(String(err))}</div>`;
    return;
  }
  registerServiceWorker();
  if (!location.hash) location.hash = "#/";
  router();
}

init();
