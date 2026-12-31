/**
 * PowerPoint Sabbath School Module — Fustero.es integration via /api/proxy:
 *  - Auto-selects extended/detailed `_2` presentations by default
 *  - Language selector & Past Quarters selector (Q-1..Q-5) + Archives link
 *  - Slide #1 visual preview thumbnail via PDF.js
 *  - Inline widescreen slide viewer with fullscreen projection, keyboard/swipe nav & transitions
 *  - Direct .PPTX / .PDF download
 */
import { t } from "./i18n.js";
import { Settings, StatsStore } from "./storage.js";
import { openPdfModal, proxiedUrl, renderPdfThumbToImg } from "./pdfViewer.js";

const FUSTERO_BASE = "https://www.fustero.es/";
const API_SS_BASE = "https://sabbath-school.adventech.io/api/v2";

function mapAppLangToPage(appLang) {
  if (appLang === "sw") return "index_sw.php";
  if (appLang === "rw") return "index_rw.php";
  if (appLang === "en") return "index_en.php";
  return "index_fr.php";
}

function codeFromPage(page) {
  if (page === "index.php") return "es";
  const m = /index_([a-z0-9]+)\.php/i.exec(page);
  return m ? m[1] : "fr";
}

function resolveFusteroUrl(href) {
  const clean = String(href || "").trim().replace(/&amp;/g, "&");
  if (!clean) return "";
  if (/^https?:\/\//i.test(clean)) return clean.replace(/ /g, "%20");
  return (FUSTERO_BASE + clean.replace(/^\/+/, "")).replace(/ /g, "%20");
}

function isExtendedUrl(url) {
  return /(_2|_ext|extended|etendu|detail|complet)\.(pdf|pptx|ppsx|ppt)$/i.test(String(url || "").split("?")[0]);
}

function parseFusteroHtml(rawHtml, page) {
  const clean = String(rawHtml || "").replace(/<!--[\s\S]*?-->/g, "");
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, "text/html");

  // Languages
  const langs = [];
  const seenLang = new Set();
  doc.querySelectorAll('a[href^="index"]').forEach((a) => {
    const href = a.getAttribute("href") || "";
    if (!/^index(?:_[a-z0-9]+)?\.php$/i.test(href)) return;
    if (seenLang.has(href)) return;
    const name = (a.textContent || "").trim();
    if (!name) return;
    seenLang.add(href);
    langs.push({ page: href, name, code: codeFromPage(href) });
  });

  // Lessons
  let quarterTitle = "";
  const lessons = [];
  doc.querySelectorAll("section.w3-container.w3-row").forEach((sec, idx) => {
    const anchors = Array.from(sec.querySelectorAll("a[href]"));
    const hrefs = anchors.map((a) => a.getAttribute("href") || "");
    if (!hrefs.length && !quarterTitle) {
      const p = sec.querySelector("p");
      if (p) quarterTitle = p.textContent.trim();
      return;
    }
    const hasMedia = hrefs.some((h) => /\.(pptx?|ppsx|pdf)$/i.test(h));
    if (!hasMedia) return;

    const dateSpan = sec.querySelector("span.w3-large, span.w3-medium");
    const dateText = dateSpan ? dateSpan.textContent.trim() : "";
    const textDiv = sec.querySelector(".w3-white, .w3-light-grey") || sec;
    const rawText = (textDiv.textContent || "").replace(dateText, "").replace(/\s+/g, " ").trim();
    const numMatch = /^(\d{1,2})\.\s*(.+)$/.exec(rawText);
    const lessonNumber = numMatch ? Number(numMatch[1]) : null;
    const title = numMatch ? numMatch[2].trim() : rawText;

    const pptxList = [];
    const pdfList = [];
    let questionsPdf = null;
    let infographicUrl = null;
    for (const h of hrefs) {
      const low = h.toLowerCase();
      const abs = resolveFusteroUrl(h);
      if (/\.(pptx|ppsx|ppt)$/.test(low)) {
        if (!pptxList.includes(abs)) pptxList.push(abs);
      } else if ((low.includes("infografia") || low.includes("infographic")) && /\.(png|jpe?g)$/.test(low)) {
        if (!infographicUrl) infographicUrl = abs;
      } else if (low.endsWith(".pdf")) {
        if (low.includes("question") || low.includes("pregunta")) {
          if (!questionsPdf) questionsPdf = abs;
        } else if (!low.includes("outline") && !low.includes("esquema") && !low.includes("resumen")) {
          if (!pdfList.includes(abs)) pdfList.push(abs);
        }
      }
    }

    const extPptx = pptxList.find(isExtendedUrl);
    const stdPptx = pptxList.find((u) => !isExtendedUrl(u));
    const extPdf = pdfList.find(isExtendedUrl);
    const stdPdf = pdfList.find((u) => !isExtendedUrl(u));

    lessons.push({
      id: lessonNumber ? `lesson_${String(lessonNumber).padStart(2, "0")}` : `aux_${idx}`,
      lessonNumber,
      dateText,
      title: title || dateText,
      pptxUrl: extPptx || stdPptx || null,
      stdPptxUrl: extPptx ? stdPptx : null,
      pdfUrl: extPdf || stdPdf || null,
      stdPdfUrl: extPdf ? stdPdf : null,
      questionsPdf,
      infographicUrl,
      isExtended: Boolean(extPptx || extPdf),
    });
  });

  return { page, quarterTitle, langs, lessons };
}

function generateQuarterRefs() {
  const now = new Date();
  let y = now.getFullYear();
  let q = Math.floor(now.getMonth() / 3) + 1;
  const refs = [];
  for (let i = 0; i < 6; i++) {
    refs.push({
      year: y,
      quarter: q,
      tag: `${y}t${q}`,
      adventechId: `${y}-${String(q).padStart(2, "0")}`,
      isCurrent: i === 0,
    });
    if (q === 1) { y--; q = 4; } else q--;
  }
  return refs;
}

export function createPowerPointController({ container, lang, setHeader, openModal, closeModal, showToast }) {
  let page = Settings.getPptLang() || mapAppLangToPage(lang);
  let langs = [];
  let quarterRefs = generateQuarterRefs();
  let activeRef = quarterRefs[0];
  let lessons = [];
  let quarterTitle = "";
  const preferStandard = new Set();

  const escapeHtml = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const openLangPicker = () => {
    const list = langs.length ? langs : [
      { page: "index_fr.php", name: "Français", code: "fr" },
      { page: "index_en.php", name: "English", code: "en" },
      { page: "index_sw.php", name: "Kiswahili", code: "sw" },
      { page: "index_rw.php", name: "Kinyarwanda", code: "rw" },
      { page: "index.php", name: "Español", code: "es" },
    ];
    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>🌐 ${t("ss_choose_language", lang)}</h2>
          <button class="icon-btn" data-close-modal>✕</button>
        </div>
        <div class="modal-body stack" style="gap:6px;">
          ${list.map((l) => `
            <button class="settings-tile" data-ppt-lang="${l.page}">
              <strong class="grow">${escapeHtml(l.name)}</strong>
              <span style="opacity:0.7;">${l.code.toUpperCase()}</span>
            </button>`).join("")}
        </div>
      </div>
    `);
    document.querySelectorAll("[data-ppt-lang]").forEach((btn) => {
      btn.onclick = () => {
        page = btn.dataset.pptLang;
        Settings.setPptLang(page);
        activeRef = quarterRefs[0];
        closeModal();
        loadCurrent();
      };
    });
  };

  const renderLoading = () => {
    container.innerHTML = `<div class="boot-loader" style="min-height:40vh;"><div class="spinner"></div><p>${t("loading", lang)}</p></div>`;
  };

  const loadCurrent = async () => {
    setHeader(t("hub_card_ppt_title", lang), codeFromPage(page).toUpperCase(), [
      { label: "🌐", title: t("ss_choose_language", lang), onClick: openLangPicker },
      { label: "↻", title: "Actualiser", onClick: loadCurrent },
    ]);
    renderLoading();
    try {
      const res = await fetch(proxiedUrl(`${FUSTERO_BASE}${page}`));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const parsed = parseFusteroHtml(html, page);
      langs = parsed.langs;
      quarterTitle = parsed.quarterTitle;
      lessons = parsed.lessons;
      renderLessons();
    } catch {
      container.innerHTML = `
        <div class="card stack" style="align-items:center;text-align:center;padding:28px;">
          <div style="font-size:40px;">📽</div>
          <p style="margin:0;">${t("ss_network_error", lang)}</p>
          <div class="row">
            <button class="btn btn-primary" id="ppt-retry">${t("retry", lang)}</button>
            <a href="${FUSTERO_BASE}${page}" target="_blank" rel="noopener" class="btn btn-outline" style="text-decoration:none;">Fustero.es ↗</a>
          </div>
        </div>`;
      document.getElementById("ppt-retry")?.addEventListener("click", loadCurrent);
    }
  };

  const loadPastQuarter = async (ref) => {
    activeRef = ref;
    if (ref.isCurrent) { loadCurrent(); return; }
    renderLoading();
    const code = codeFromPage(page);
    const ssLang = code === "rw" ? "kin" : code;
    let ssTitles = [];
    try {
      const r = await fetch(proxiedUrl(`${API_SS_BASE}/${ssLang}/quarterlies/${ref.adventechId}/index.json`));
      if (r.ok) {
        const d = await r.json();
        quarterTitle = d.quarterly?.title || ref.tag.toUpperCase();
        ssTitles = d.lessons || [];
      }
    } catch {}
    lessons = Array.from({ length: 13 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, "0");
      const meta = ssTitles[idx];
      return {
        id: `past_${ref.tag}_${n}`,
        lessonNumber: idx + 1,
        dateText: meta ? `${meta.start_date} – ${meta.end_date}` : "",
        title: meta?.title || `Leçon ${idx + 1}`,
        pptxUrl: `${FUSTERO_BASE}${code}_${ref.tag}${n}.pptx`,
        pdfUrl: `${FUSTERO_BASE}${code}_${ref.tag}${n}.pdf`,
        stdPptxUrl: null,
        stdPdfUrl: null,
        questionsPdf: null,
        infographicUrl: `${FUSTERO_BASE}${code}_${ref.tag}${n}_infografia.jpg`,
        isExtended: false,
      };
    });
    renderLessons();
  };

  const renderLessons = () => {
    container.innerHTML = `
      <div class="stack">
        <div class="card stack" style="gap:8px;padding:12px 14px;">
          <div class="row-between">
            <div>
              <div style="font-size:11px;font-weight:800;color:var(--primary);text-transform:uppercase;">${t("ppt_quarters_label", lang)}</div>
              <div style="font-size:15px;font-weight:800;">${escapeHtml(quarterTitle || activeRef.tag.toUpperCase())}</div>
            </div>
            <a href="${FUSTERO_BASE}previous.php" target="_blank" rel="noopener" class="btn btn-outline" style="text-decoration:none;padding:6px 10px;font-size:11.5px;">${t("ppt_archives_older", lang)} ↗</a>
          </div>
          <div class="ss-day-tabs">
            ${quarterRefs.map((ref, i) => `
              <button class="ss-day-tab ${activeRef.tag === ref.tag ? "active" : ""}" data-qref="${i}">
                ${ref.isCurrent ? t("ppt_current_quarter", lang) : `T${ref.quarter} ${ref.year}`}
              </button>`).join("")}
          </div>
        </div>

        <div class="ppt-grid">
          ${lessons.map((l, i) => {
            const useStd = preferStandard.has(l.id);
            const activePdf = (useStd && l.stdPdfUrl) ? l.stdPdfUrl : l.pdfUrl;
            const activePptx = (useStd && l.stdPptxUrl) ? l.stdPptxUrl : l.pptxUrl;
            return `
              <div class="ppt-card">
                <div class="ppt-thumb-wrap" data-open-slide="${i}">
                  <img id="ppt-thumb-${i}" class="hidden" alt="${escapeHtml(l.title)}" />
                  <div id="ppt-ph-${i}" style="text-align:center;padding:12px;">
                    <div style="font-size:34px;">📽</div>
                    <div style="font-size:12px;opacity:0.9;">${escapeHtml(l.lessonNumber ? `Leçon ${l.lessonNumber}` : "Présentation")}</div>
                  </div>
                  <span class="ppt-badge">${t("ppt_slide_1_badge", lang)}</span>
                  ${l.isExtended && !useStd ? `<span class="ppt-badge right">★ ${t("ppt_detailed_badge", lang)}</span>` : ""}
                </div>
                <div style="padding:12px;" class="stack">
                  <div>
                    <div style="font-size:11px;font-weight:700;color:var(--primary);">${escapeHtml(l.dateText || "")}</div>
                    <div style="font-size:14.5px;font-weight:800;margin-top:2px;">${escapeHtml(l.lessonNumber ? `${l.lessonNumber}. ${l.title}` : l.title)}</div>
                  </div>
                  <div class="row" style="flex-wrap:wrap;gap:6px;">
                    ${activePdf ? `<button class="btn btn-primary grow" data-open-slide="${i}" style="padding:8px 10px;font-size:12px;">▶ ${t("ppt_view_slides", lang)}</button>` : ""}
                    ${activePptx ? `<a href="${activePptx}" target="_blank" rel="noopener" class="btn btn-outline" style="text-decoration:none;padding:8px 10px;font-size:12px;">⬇ .PPTX</a>` : ""}
                    ${activePdf && !activePptx ? `<a href="${activePdf}" target="_blank" rel="noopener" class="btn btn-outline" style="text-decoration:none;padding:8px 10px;font-size:12px;">⬇ .PDF</a>` : ""}
                    ${l.questionsPdf ? `<button class="btn btn-soft" data-open-q="${i}" style="padding:8px 10px;font-size:12px;">❓</button>` : ""}
                  </div>
                  ${l.isExtended && (l.stdPdfUrl || l.stdPptxUrl) ? `
                    <button class="chip" data-toggle-std="${i}" style="align-self:flex-start;font-size:11px;">
                      ${useStd ? t("ppt_switch_detailed", lang) : t("ppt_switch_standard", lang)}
                    </button>` : ""}
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>
    `;

    // Progressively render Slide #1 previews for the first 6 lessons
    lessons.slice(0, 6).forEach((l, i) => {
      const imgEl = document.getElementById(`ppt-thumb-${i}`);
      const phEl = document.getElementById(`ppt-ph-${i}`);
      const useStd = preferStandard.has(l.id);
      const pdfUrl = (useStd && l.stdPdfUrl) ? l.stdPdfUrl : l.pdfUrl;
      if (pdfUrl && imgEl) {
        renderPdfThumbToImg(pdfUrl, imgEl).then((ok) => {
          if (ok && phEl) phEl.classList.add("hidden");
        });
      }
    });

    container.querySelectorAll("[data-qref]").forEach((btn) => {
      btn.onclick = () => loadPastQuarter(quarterRefs[Number(btn.dataset.qref)]);
    });
    container.querySelectorAll("[data-toggle-std]").forEach((btn) => {
      btn.onclick = () => {
        const l = lessons[Number(btn.dataset.toggleStd)];
        if (preferStandard.has(l.id)) preferStandard.delete(l.id);
        else preferStandard.add(l.id);
        renderLessons();
      };
    });
    container.querySelectorAll("[data-open-slide]").forEach((el) => {
      el.onclick = () => {
        const l = lessons[Number(el.dataset.openSlide)];
        const useStd = preferStandard.has(l.id);
        const pdfUrl = (useStd && l.stdPdfUrl) ? l.stdPdfUrl : l.pdfUrl;
        const pptxUrl = (useStd && l.stdPptxUrl) ? l.stdPptxUrl : l.pptxUrl;
        if (pdfUrl) {
          StatsStore.recordPptView(l.id);
          openPdfModal({
            title: l.title,
            url: pdfUrl,
            downloadUrl: pptxUrl || pdfUrl,
            downloadLabel: pptxUrl ? "⬇ .PPTX" : "⬇ .PDF",
            slideMode: true,
            lang,
            openModal,
            closeModal,
          });
        } else if (pptxUrl) {
          window.open(pptxUrl, "_blank", "noopener");
        } else {
          showToast("Aucun diaporama disponible");
        }
      };
    });
    container.querySelectorAll("[data-open-q]").forEach((el) => {
      el.onclick = () => {
        const l = lessons[Number(el.dataset.openQ)];
        if (l.questionsPdf) {
          openPdfModal({ title: `${t("ppt_questions", lang)} — ${l.title}`, url: l.questionsPdf, downloadUrl: l.questionsPdf, lang, openModal, closeModal });
        }
      };
    });
  };

  loadCurrent();
  return { destroy: () => {} };
}
