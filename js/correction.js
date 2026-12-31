/**
 * Hymn Correction Dialog matching Android HymnCorrectionDialog.kt.
 * Sends formatted report directly to WhatsApp (+243847128656) or Email (irakbud1@gmail.com).
 */
import { t } from "./i18n.js";
import { matchDualBookNumber } from "./search.js";

const SUPPORT_WA = "243847128656";
const SUPPORT_EMAIL = "irakbud1@gmail.com";

export function openCorrectionModal(hymns, lang, initialHymn, openModal, closeModal, showToast) {
  let numInput = initialHymn ? String(initialHymn.id) : "";
  let selectedHymn = initialHymn || null;
  let details = "";
  const selectedErrors = new Set();
  const selectedStanzas = new Set();

  const errorOptions = lang === "en"
    ? ["Wrong lyrics / typo", "Missing word or line", "Wrong hymn number", "Title / Author / Key", "Other"]
    : lang === "sw"
    ? ["Maandishi si sahihi", "Neno au mstari umekosekana", "Namba si sahihi", "Kichwa / Mtunzi / Ufunguo", "Nyingine"]
    : lang === "rw"
    ? ["Amagambo atanditswe neza", "Ijambo riburamo", "Umubare utari wo", "Umutwe / Umwanditsi", "Ikindi"]
    : ["Texte incorrect / faute", "Mot ou ligne manquante", "Mauvais numéro", "Titre / Auteur / Clé", "Autre"];

  const stanzaOptions = lang === "en"
    ? ["Title", "Stanza 1", "Stanza 2", "Stanza 3", "Stanza 4", "Chorus", "Author / Key"]
    : lang === "sw"
    ? ["Kichwa", "Ubeti 1", "Ubeti 2", "Ubeti 3", "Ubeti 4", "Kiitikio", "Mtunzi / Ufunguo"]
    : lang === "rw"
    ? ["Umutwe", "Igitero 1", "Igitero 2", "Igitero 3", "Igitero 4", "Inyikirizo", "Umwanditsi"]
    : ["Titre", "Strophe 1", "Strophe 2", "Strophe 3", "Strophe 4", "Refrain", "Auteur / Clé"];

  const buildReport = () => {
    const lines = [
      "📝 *SIGNALEMENT / CORRECTION DE CANTIQUE*",
      "Application : Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato (PWA v1.0.20)",
    ];
    if (selectedHymn) {
      const kd = selectedHymn.kitabuKidogoId && String(selectedHymn.kitabuKidogoId) !== "-1" ? ` | Kidogo № ${selectedHymn.kitabuKidogoId}` : "";
      lines.push(`Cantique : Kikuu № ${selectedHymn.id}${kd} — ${selectedHymn.title}`);
    } else if (numInput.trim()) {
      lines.push(`Numéro saisi : ${numInput.trim()}`);
    }
    if (selectedErrors.size) lines.push(`Type d'erreur : ${Array.from(selectedErrors).join(", ")}`);
    if (selectedStanzas.size) lines.push(`Partie(s) : ${Array.from(selectedStanzas).join(", ")}`);
    if (details.trim()) {
      lines.push("");
      lines.push("Détails / Texte corrigé :");
      lines.push(details.trim());
    }
    return lines.join("\n");
  };

  const render = () => {
    const dual = matchDualBookNumber(hymns, numInput);
    const matchInfo = dual.kikuuExact || dual.kidogoMatches[0] || selectedHymn;
    if (dual.kikuuExact && !selectedHymn) selectedHymn = dual.kikuuExact;

    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <h2>✏️ ${t("corr_title", lang)}</h2>
          <button class="icon-btn" data-close-modal aria-label="Close">✕</button>
        </div>
        <div class="modal-body stack">
          <p style="margin:0;font-size:13px;color:var(--on-surface-variant);">${t("corr_subtitle", lang)}</p>

          <div>
            <label class="field-label">${t("corr_hymn_number_label", lang)}</label>
            <input type="text" id="corr-num" class="text-input" value="${numInput}" placeholder="Ex: 125" />
            ${matchInfo ? `<div style="font-size:12px;color:var(--primary);margin-top:4px;font-weight:700;">→ № ${matchInfo.id} — ${matchInfo.title}</div>` : ""}
          </div>

          <div>
            <label class="field-label">${t("corr_error_type_label", lang)}</label>
            <div class="chip-row">
              ${errorOptions.map((o) => `<button type="button" class="chip ${selectedErrors.has(o) ? "selected" : ""}" data-err="${o}">${o}</button>`).join("")}
            </div>
          </div>

          <div>
            <label class="field-label">${t("corr_stanza_label", lang)}</label>
            <div class="chip-row">
              ${stanzaOptions.map((s) => `<button type="button" class="chip ${selectedStanzas.has(s) ? "selected" : ""}" data-st="${s}">${s}</button>`).join("")}
            </div>
          </div>

          <div>
            <label class="field-label">${t("corr_details_label", lang)}</label>
            <textarea id="corr-details" class="text-area" rows="3" placeholder="${t("corr_details_hint", lang)}">${details}</textarea>
          </div>

          <div style="font-size:11.5px;color:var(--on-surface-variant);background:var(--surface-variant);padding:8px 10px;border-radius:10px;">
            WhatsApp : +${SUPPORT_WA} • Email : ${SUPPORT_EMAIL}
          </div>

          <div class="row" style="gap:10px;">
            <button type="button" id="corr-send-wa" class="btn btn-wa grow">💬 WhatsApp</button>
            <button type="button" id="corr-send-mail" class="btn btn-primary grow">✉ Email</button>
          </div>
        </div>
      </div>
    `);

    const numEl = document.getElementById("corr-num");
    if (numEl) {
      numEl.addEventListener("input", (e) => {
        numInput = e.target.value;
        const m = matchDualBookNumber(hymns, numInput);
        selectedHymn = m.kikuuExact || m.kidogoMatches[0] || null;
      });
    }
    const detEl = document.getElementById("corr-details");
    if (detEl) detEl.addEventListener("input", (e) => { details = e.target.value; });

    document.querySelectorAll("[data-err]").forEach((btn) => {
      btn.onclick = () => {
        const val = btn.dataset.err;
        if (selectedErrors.has(val)) selectedErrors.delete(val);
        else selectedErrors.add(val);
        btn.classList.toggle("selected");
      };
    });
    document.querySelectorAll("[data-st]").forEach((btn) => {
      btn.onclick = () => {
        const val = btn.dataset.st;
        if (selectedStanzas.has(val)) selectedStanzas.delete(val);
        else selectedStanzas.add(val);
        btn.classList.toggle("selected");
      };
    });

    const validate = () => {
      if (!numInput.trim() && !selectedHymn) { showToast(t("corr_hymn_number_label", lang)); return false; }
      return true;
    };

    document.getElementById("corr-send-wa")?.addEventListener("click", () => {
      if (!validate()) return;
      const report = buildReport();
      window.open(`https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent(report)}`, "_blank", "noopener");
      closeModal();
    });
    document.getElementById("corr-send-mail")?.addEventListener("click", () => {
      if (!validate()) return;
      const report = buildReport();
      const subj = `Correction cantique — Nyimbo za Kristo`;
      window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(report)}`;
      closeModal();
    });
  };

  render();
}
