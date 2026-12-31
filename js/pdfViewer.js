/**
 * Shared HiDPI PDF.js canvas viewer for:
 *  - Hymn Sheet Music (vertical scroll + zoom + Prev/Next hymn)
 *  - Sabbath School official PDFs (page-by-page + download)
 *  - PowerPoint PDF Slides (16:9 widescreen slide mode, transitions, fullscreen TV/projector, keyboard/swipe)
 */
import { t } from "./i18n.js";

let pdfjsLibPromise = null;

export async function getPdfJs() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import("../vendor/pdfjs/pdf.min.mjs").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "./vendor/pdfjs/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsLibPromise;
}

export function directOrProxiedImg(rawUrl) {
  return rawUrl || "";
}

export function proxiedUrl(rawUrl) {
  if (!rawUrl) return "";
  if (rawUrl.startsWith("./") || rawUrl.startsWith("/") || rawUrl.startsWith(location.origin)) {
    return rawUrl;
  }
  return `./api/proxy?url=${encodeURIComponent(rawUrl)}`;
}

export async function renderPdfThumbToImg(pdfUrl, targetImgEl) {
  try {
    const pdfjs = await getPdfJs();
    const doc = await pdfjs.getDocument({ url: proxiedUrl(pdfUrl), withCredentials: false }).promise;
    const page = await doc.getPage(1);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, 640 / Math.max(1, vp1.width));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    targetImgEl.src = canvas.toDataURL("image/jpeg", 0.84);
    targetImgEl.classList.remove("hidden");
    doc.destroy();
    return true;
  } catch {
    return false;
  }
}

export async function openPdfModal({
  title,
  url,
  lang = "fr",
  slideMode = false,
  downloadUrl = null,
  downloadLabel = null,
  hasPrevItem = false,
  hasNextItem = false,
  onPrevItem = null,
  onNextItem = null,
  openModal,
  closeModal,
}) {
  let zoom = 1.0;
  let currentSlide = 1;
  let totalPages = 0;
  let pdfDoc = null;
  let animStyle = "fade";

  const dlHref = downloadUrl || url;
  const headerActions = `
    <div class="row" style="gap:2px;flex-shrink:0;">
      ${slideMode ? `<button class="icon-btn" id="pdf-fs-btn" title="${t("ppt_fullscreen", lang)}">⛶</button>` : ""}
      ${dlHref ? `<a href="${dlHref}" target="_blank" rel="noopener" download class="icon-btn" title="Download" style="text-decoration:none;color:#fff;">⬇</a>` : ""}
      <button class="icon-btn" data-close-modal aria-label="Close">✕</button>
    </div>
  `;

  const sheetToolbar = !slideMode ? `
    <div class="row-between" style="background:var(--topbar-bg);color:#fff;padding:6px 12px;border-top:1px solid rgba(255,255,255,0.14);">
      <div class="row" style="gap:4px;">
        <button class="icon-btn" id="pdf-zoom-out" aria-label="Zoom out" style="width:34px;height:34px;">−</button>
        <span id="pdf-zoom-label" style="font-size:12px;font-weight:700;min-width:40px;text-align:center;">100%</span>
        <button class="icon-btn" id="pdf-zoom-in" aria-label="Zoom in" style="width:34px;height:34px;">+</button>
      </div>
      <div class="row" style="gap:6px;">
        ${hasPrevItem ? `<button class="topbar-pill-btn" id="pdf-prev-hymn">◀ Préc.</button>` : ""}
        ${hasNextItem ? `<button class="topbar-pill-btn" id="pdf-next-hymn">Suiv. ▶</button>` : ""}
      </div>
    </div>
  ` : `
    <div class="row-between" style="background:#0F172A;color:#fff;padding:4px 12px;border-top:1px solid #334155;">
      <button class="topbar-pill-btn" id="pdf-anim-btn" title="Animation">✨ ${t("ppt_anim_fade", lang)}</button>
      <span style="font-size:11px;color:#94A3B8;">← → / Swipe</span>
    </div>
  `;

  openModal(`
    <div class="modal-dialog ${slideMode ? "fullscreen" : "wide"}" id="pdf-dialog-shell">
      <div class="modal-header">
        <h2 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0;">${escapeHtml(title)}</h2>
        ${headerActions}
      </div>
      ${sheetToolbar}
      <div class="pdf-stage ${slideMode ? "slide-mode slide-anim-fade" : ""}" id="pdf-stage">
        <div class="spinner" style="margin:40px auto;"></div>
      </div>
      ${slideMode ? `
        <div class="modal-footer" style="justify-content:space-between;align-items:center;background:#0F172A;border-top:1px solid #334155;">
          <button class="btn btn-outline" id="pdf-prev-slide" style="color:#fff;border-color:#64748B;">◀ ${t("ss_prev_day", lang).replace(/Jour|Siku|Umunsi|Previous/i, "").trim() || "Préc."}</button>
          <span id="pdf-slide-counter" style="color:#FAE8B2;font-weight:800;font-variant-numeric:tabular-nums;">— / —</span>
          <div class="row" style="gap:6px;">
            ${downloadUrl ? `<a href="${downloadUrl}" target="_blank" rel="noopener" class="btn btn-gold" style="text-decoration:none;padding:8px 12px;font-size:12px;">${escapeHtml(downloadLabel || ".PPTX")}</a>` : ""}
            <button class="btn btn-gold" id="pdf-next-slide">Suiv. ▶</button>
          </div>
        </div>
      ` : ""}
    </div>
  `);

  const stage = document.getElementById("pdf-stage");
  const counterEl = document.getElementById("pdf-slide-counter");

  const renderAllPages = async () => {
    if (!pdfDoc || !stage) return;
    stage.innerHTML = "";
    const containerW = Math.max(280, stage.clientWidth - 28);
    const dpr = Math.min(2.2, window.devicePixelRatio || 1.5);
    for (let i = 1; i <= totalPages; i++) {
      const page = await pdfDoc.getPage(i);
      const vp1 = page.getViewport({ scale: 1 });
      const baseScale = (containerW / vp1.width) * zoom;
      const vp = page.getViewport({ scale: baseScale * dpr });
      const canvas = document.createElement("canvas");
      canvas.className = "pdf-canvas-page";
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      canvas.style.width = `${Math.round(vp1.width * baseScale)}px`;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      stage.appendChild(canvas);
    }
  };

  const renderSingleSlide = async (num) => {
    if (!pdfDoc || !stage) return;
    currentSlide = Math.max(1, Math.min(totalPages, num));
    if (counterEl) counterEl.textContent = `${currentSlide} / ${totalPages}`;
    const page = await pdfDoc.getPage(currentSlide);
    const vp1 = page.getViewport({ scale: 1 });
    const maxW = Math.max(320, stage.clientWidth - 20);
    const maxH = Math.max(200, stage.clientHeight - 20);
    const fitScale = Math.min(maxW / vp1.width, maxH / vp1.height);
    const dpr = Math.min(2.2, window.devicePixelRatio || 1.5);
    const vp = page.getViewport({ scale: fitScale * dpr });
    const canvas = document.createElement("canvas");
    canvas.className = "pdf-canvas-page";
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    canvas.style.width = `${Math.round(vp1.width * fitScale)}px`;
    canvas.style.height = `${Math.round(vp1.height * fitScale)}px`;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    stage.classList.remove("slide-anim-fade", "slide-anim-depth", "slide-anim-3d");
    void stage.offsetWidth;
    stage.classList.add(`slide-anim-${animStyle}`);
    stage.innerHTML = "";
    stage.appendChild(canvas);
  };

  try {
    const pdfjs = await getPdfJs();
    pdfDoc = await pdfjs.getDocument({ url: proxiedUrl(url), withCredentials: false }).promise;
    totalPages = pdfDoc.numPages;
    if (slideMode) {
      await renderSingleSlide(1);
    } else {
      await renderAllPages();
    }
  } catch (err) {
    if (stage) {
      stage.innerHTML = `
        <div style="color:#fff;text-align:center;padding:30px;max-width:420px;">
          <p style="font-size:34px;margin:0 0 10px;">📄</p>
          <p>${escapeHtml(String(err?.message || "Impossible d'afficher le PDF"))}</p>
          ${dlHref ? `<a href="${dlHref}" target="_blank" rel="noopener" class="btn btn-gold" style="text-decoration:none;margin-top:10px;">Ouvrir / Télécharger</a>` : ""}
        </div>`;
    }
  }

  // Bind controls
  const zIn = document.getElementById("pdf-zoom-in");
  const zOut = document.getElementById("pdf-zoom-out");
  const zLbl = document.getElementById("pdf-zoom-label");
  if (zIn) zIn.onclick = () => { zoom = Math.min(2.6, zoom + 0.2); if (zLbl) zLbl.textContent = `${Math.round(zoom * 100)}%`; renderAllPages(); };
  if (zOut) zOut.onclick = () => { zoom = Math.max(0.6, zoom - 0.2); if (zLbl) zLbl.textContent = `${Math.round(zoom * 100)}%`; renderAllPages(); };

  const pHymn = document.getElementById("pdf-prev-hymn");
  const nHymn = document.getElementById("pdf-next-hymn");
  if (pHymn && onPrevItem) pHymn.onclick = () => { cleanup(); onPrevItem(); };
  if (nHymn && onNextItem) nHymn.onclick = () => { cleanup(); onNextItem(); };

  const prevSlideBtn = document.getElementById("pdf-prev-slide");
  const nextSlideBtn = document.getElementById("pdf-next-slide");
  if (prevSlideBtn) prevSlideBtn.onclick = () => renderSingleSlide(currentSlide - 1);
  if (nextSlideBtn) nextSlideBtn.onclick = () => renderSingleSlide(currentSlide + 1);

  const animBtn = document.getElementById("pdf-anim-btn");
  if (animBtn) {
    const styles = ["fade", "depth", "3d"];
    animBtn.onclick = () => {
      const nextIdx = (styles.indexOf(animStyle) + 1) % styles.length;
      animStyle = styles[nextIdx];
      animBtn.textContent = `✨ ${t(`ppt_anim_${animStyle}`, lang)}`;
    };
  }

  const fsBtn = document.getElementById("pdf-fs-btn");
  const shell = document.getElementById("pdf-dialog-shell");
  if (fsBtn && shell) {
    fsBtn.onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else shell.requestFullscreen?.().catch(() => {});
    };
  }

  // Keyboard & Swipe support for slide mode
  const onKey = (e) => {
    if (!document.getElementById("pdf-stage")) { cleanup(); return; }
    if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
      if (slideMode) { e.preventDefault(); renderSingleSlide(currentSlide + 1); }
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      if (slideMode) { e.preventDefault(); renderSingleSlide(currentSlide - 1); }
    }
  };
  let touchStartX = null;
  const onTouchStart = (e) => { touchStartX = e.touches?.[0]?.clientX ?? null; };
  const onTouchEnd = (e) => {
    if (!slideMode || touchStartX === null) return;
    const dx = (e.changedTouches?.[0]?.clientX ?? touchStartX) - touchStartX;
    if (dx < -50) renderSingleSlide(currentSlide + 1);
    else if (dx > 50) renderSingleSlide(currentSlide - 1);
    touchStartX = null;
  };

  if (slideMode && stage) {
    stage.addEventListener("touchstart", onTouchStart, { passive: true });
    stage.addEventListener("touchend", onTouchEnd, { passive: true });
  }
  window.addEventListener("keydown", onKey);

  const cleanup = () => {
    window.removeEventListener("keydown", onKey);
    try { pdfDoc?.destroy(); } catch {}
  };
  document.querySelectorAll("[data-close-modal]").forEach((el) => el.addEventListener("click", cleanup, { once: true }));
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
