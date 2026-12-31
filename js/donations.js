/**
 * Donation dialog matching Android DonationDialog.kt & DonationPaymentService.kt:
 *  - Auto-detected country + searchable world country picker
 *  - Official Mobile Money & Visa/Mastercard operator logos (logo_op_*.png)
 *  - Direct repeatable Chariow checkout + direct DRC fallback (+243847128656)
 */
import { t } from "./i18n.js";

export const CHARIOW_SUPPORT_URL = "https://neprzzeu.mychariow.online/prd_vw6j1tmo/checkout";
export const DIRECT_SUPPORT_PHONE = "+243847128656";

const FEATURED_COUNTRIES = [
  { iso: "CD", flag: "🇨🇩", fr: "RD Congo", en: "DR Congo", sw: "Jamhuri ya Kidemokrasia ya Kongo", rw: "RDC", ops: [["mpesa", "M-Pesa"], ["orange", "Orange Money"], ["airtel", "Airtel Money"], ["africell", "Afrimoney"]] },
  { iso: "RW", flag: "🇷🇼", fr: "Rwanda", en: "Rwanda", sw: "Rwanda", rw: "Rwanda", ops: [["mtn", "MTN MoMo"], ["airtel", "Airtel Money"]] },
  { iso: "TZ", flag: "🇹🇿", fr: "Tanzanie", en: "Tanzania", sw: "Tanzania", rw: "Tanzaniya", ops: [["mpesa", "M-Pesa"], ["tigo", "Mixx / Tigo Pesa"], ["airtel", "Airtel Money"], ["halopesa", "HaloPesa"]] },
  { iso: "KE", flag: "🇰🇪", fr: "Kenya", en: "Kenya", sw: "Kenya", rw: "Kenya", ops: [["mpesa", "M-Pesa"], ["airtel", "Airtel Money"]] },
  { iso: "UG", flag: "🇺🇬", fr: "Ouganda", en: "Uganda", sw: "Uganda", rw: "Uganda", ops: [["mtn", "MTN MoMo"], ["airtel", "Airtel Money"]] },
  { iso: "MZ", flag: "🇲🇿", fr: "Mozambique", en: "Mozambique", sw: "Msumbiji", rw: "Mozambike", ops: [["mpesa", "M-Pesa"], ["movitel", "e-Mola"]] },
  { iso: "BI", flag: "🇧🇮", fr: "Burundi", en: "Burundi", sw: "Burundi", rw: "Uburundi", ops: [["lumicash", "Lumicash"], ["ecocash", "EcoCash"]] },
  { iso: "CM", flag: "🇨🇲", fr: "Cameroun", en: "Cameroon", sw: "Kamerun", rw: "Kameruni", ops: [["mtn", "MTN MoMo"], ["orange", "Orange Money"]] },
  { iso: "CI", flag: "🇨🇮", fr: "Côte d'Ivoire", en: "Côte d'Ivoire", sw: "Kodivaa", rw: "Kote d'Iwuwari", ops: [["orange", "Orange Money"], ["mtn", "MTN MoMo"]] },
  { iso: "SN", flag: "🇸🇳", fr: "Sénégal", en: "Senegal", sw: "Senegali", rw: "Senegali", ops: [["orange", "Orange Money"]] },
  { iso: "CG", flag: "🇨🇬", fr: "Congo-Brazzaville", en: "Republic of the Congo", sw: "Kongo-Brazzaville", rw: "Kongo-Brazzaville", ops: [["mtn", "MTN MoMo"], ["airtel", "Airtel Money"]] },
  { iso: "GA", flag: "🇬🇦", fr: "Gabon", en: "Gabon", sw: "Gaboni", rw: "Gaboni", ops: [["airtel", "Airtel Money"]] },
  { iso: "GH", flag: "🇬🇭", fr: "Ghana", en: "Ghana", sw: "Ghana", rw: "Gana", ops: [["mtn", "MTN MoMo"], ["airtel", "AT Money"]] },
  { iso: "NG", flag: "🇳🇬", fr: "Nigéria", en: "Nigeria", sw: "Nijeria", rw: "Nijeriya", ops: [["mtn", "MTN MoMo"], ["airtel", "Airtel Money"]] },
  { iso: "ZM", flag: "🇿🇲", fr: "Zambie", en: "Zambia", sw: "Zambia", rw: "Zambiya", ops: [["mtn", "MTN MoMo"], ["airtel", "Airtel Money"]] },
  { iso: "MW", flag: "🇲🇼", fr: "Malawi", en: "Malawi", sw: "Malawi", rw: "Malawi", ops: [["airtel", "Airtel Money"]] },
  { iso: "MG", flag: "🇲🇬", fr: "Madagascar", en: "Madagascar", sw: "Madagaska", rw: "Madagasikari", ops: [["orange", "Orange Money"], ["airtel", "Airtel Money"]] },
  { iso: "BJ", flag: "🇧🇯", fr: "Bénin", en: "Benin", sw: "Benini", rw: "Bene", ops: [["mtn", "MTN MoMo"]] },
  { iso: "TG", flag: "🇹🇬", fr: "Togo", en: "Togo", sw: "Togo", rw: "Togo", ops: [["tigo", "Mixx by Yas"]] },
  { iso: "BF", flag: "🇧🇫", fr: "Burkina Faso", en: "Burkina Faso", sw: "Bukinafaso", rw: "Burukina Faso", ops: [["orange", "Orange Money"]] },
  { iso: "ML", flag: "🇲🇱", fr: "Mali", en: "Mali", sw: "Mali", rw: "Mali", ops: [["orange", "Orange Money"]] },
  { iso: "GN", flag: "🇬🇳", fr: "Guinée", en: "Guinea", sw: "Gine", rw: "Gineya", ops: [["mtn", "MTN MoMo"], ["orange", "Orange Money"]] },
  { iso: "FR", flag: "🇫🇷", fr: "France", en: "France", sw: "Ufaransa", rw: "Ubufaransa", ops: [] },
  { iso: "BE", flag: "🇧🇪", fr: "Belgique", en: "Belgium", sw: "Ubelgiji", rw: "Ububiligi", ops: [] },
  { iso: "CH", flag: "🇨🇭", fr: "Suisse", en: "Switzerland", sw: "Uswisi", rw: "Ubusuwisi", ops: [] },
  { iso: "CA", flag: "🇨🇦", fr: "Canada", en: "Canada", sw: "Kanada", rw: "Kanada", ops: [] },
  { iso: "US", flag: "🇺🇸", fr: "États-Unis", en: "United States", sw: "Marekani", rw: "Leta Zunze Ubumwe", ops: [] },
  { iso: "GB", flag: "🇬🇧", fr: "Royaume-Uni", en: "United Kingdom", sw: "Uingereza", rw: "Ubwongereza", ops: [] },
  { iso: "DE", flag: "🇩🇪", fr: "Allemagne", en: "Germany", sw: "Ujerumani", rw: "Ubudage", ops: [] },
  { iso: "ZA", flag: "🇿🇦", fr: "Afrique du Sud", en: "South Africa", sw: "Afrika Kusini", rw: "Afurika y'Epfo", ops: [] },
  { iso: "INTL", flag: "🌍", fr: "Autre pays (International)", en: "Other Country (International)", sw: "Nchi Nyingine (Kimataifa)", rw: "Ikindi Gihugu (Mpuzamahanga)", ops: [] },
];

const TZ_TO_ISO = {
  "Africa/Lubumbashi": "CD", "Africa/Kinshasa": "CD",
  "Africa/Kigali": "RW", "Africa/Dar_es_Salaam": "TZ",
  "Africa/Nairobi": "KE", "Africa/Kampala": "UG",
  "Africa/Maputo": "MZ", "Africa/Bujumbura": "BI",
  "Africa/Douala": "CM", "Africa/Abidjan": "CI",
  "Africa/Dakar": "SN", "Africa/Brazzaville": "CG",
  "Africa/Libreville": "GA", "Africa/Accra": "GH",
  "Africa/Lagos": "NG", "Africa/Lusaka": "ZM",
  "Africa/Blantyre": "MW", "Indian/Antananarivo": "MG",
  "Africa/Johannesburg": "ZA", "Europe/Paris": "FR",
  "Europe/Brussels": "BE", "Europe/Zurich": "CH",
  "Europe/London": "GB", "Europe/Berlin": "DE",
  "America/New_York": "US", "America/Toronto": "CA",
};

function detectCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TZ_TO_ISO[tz]) {
      const hit = FEATURED_COUNTRIES.find((c) => c.iso === TZ_TO_ISO[tz]);
      if (hit) return hit;
    }
    const loc = (navigator.language || "").split("-")[1]?.toUpperCase();
    if (loc) {
      const hit = FEATURED_COUNTRIES.find((c) => c.iso === loc);
      if (hit) return hit;
    }
  } catch {}
  return FEATURED_COUNTRIES[0]; // Default DR Congo
}

function localizedName(c, lang) {
  return c[lang] || c.fr;
}

export function openDonationModal(lang, openModal, closeModal, showToast) {
  let selected = detectCountry();
  let searchFilter = "";

  const render = () => {
    const badges = selected.ops.length
      ? [...selected.ops.slice(0, 4).map(([k, n]) => ({ src: `./assets/images/logo_op_${k}.png`, alt: n })), { src: "./assets/images/logo_op_visa_mc.png", alt: "Visa / Mastercard" }]
      : [{ src: "./assets/images/logo_op_visa_mc.png", alt: "Visa / Mastercard" }, { src: "./assets/images/logo_op_card.png", alt: "Cards" }];

    const opsSub = selected.ops.length
      ? `${selected.ops.map((o) => o[1]).join(", ")} • Visa/Mastercard`
      : "Visa / Mastercard • International";

    const filteredCountries = FEATURED_COUNTRIES.filter((c) => {
      if (!searchFilter.trim()) return true;
      const q = searchFilter.toLowerCase();
      return c.fr.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.sw.toLowerCase().includes(q) || c.iso.toLowerCase().includes(q);
    });

    openModal(`
      <div class="modal-dialog">
        <div class="modal-header">
          <div class="row" style="gap:10px;">
            <span class="donate-heart-circle" style="width:36px;height:36px;font-size:17px;">💛</span>
            <div>
              <h2>${t("donate_title", lang)}</h2>
              <div style="font-size:11px;color:#F5D061;font-weight:600;">100% • Mobile Money &amp; Visa/Mastercard</div>
            </div>
          </div>
          <button class="icon-btn" data-close-modal aria-label="Close">✕</button>
        </div>
        <div class="modal-body stack">
          <div style="background:var(--primary-container);color:var(--on-primary-container);border-radius:14px;padding:12px;text-align:center;font-size:13.5px;line-height:1.5;">
            ${t("donate_thanks", lang)}
          </div>

          <div>
            <label class="field-label">${t("country_picker_title", lang)}</label>
            <input type="text" id="don-country-search" class="text-input" placeholder="${t("country_search_hint", lang)}" value="${searchFilter}" style="margin-bottom:6px;" />
            <select id="don-country-select" class="text-input" style="font-weight:700;">
              ${filteredCountries.map((c) => `<option value="${c.iso}" ${c.iso === selected.iso ? "selected" : ""}>${c.flag} ${localizedName(c, lang)}</option>`).join("")}
            </select>
            <div style="font-size:11.5px;color:var(--on-surface-variant);margin-top:4px;">${opsSub}</div>
          </div>

          <div class="op-logos-row">
            ${badges.map((b) => `<div class="op-logo-pill"><img src="${b.src}" alt="${b.alt}" title="${b.alt}" /></div>`).join("")}
          </div>

          <div style="background:var(--surface-variant);border:1px solid rgba(232,193,90,0.5);border-radius:12px;padding:12px;font-size:12.5px;line-height:1.6;white-space:pre-line;">
            ${t("donate_steps", lang)}
          </div>

          <a href="${CHARIOW_SUPPORT_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-navy btn-block" style="text-decoration:none;height:52px;font-size:15.5px;">
            💛 ${t("donate_cta", lang)}
          </a>

          ${selected.iso === "CD" ? `
            <button class="btn btn-outline btn-block" id="don-copy-cd">
              📱 ${t("donate_direct_cd", lang)}
            </button>
          ` : ""}

          <p style="font-size:11px;color:var(--on-surface-variant);text-align:center;margin:0;">
            ${t("donate_voluntary", lang)}
          </p>
        </div>
      </div>
    `);

    const searchInput = document.getElementById("don-country-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        searchFilter = e.target.value;
        const sel = document.getElementById("don-country-select");
        if (!sel) return;
        const list = FEATURED_COUNTRIES.filter((c) => {
          const q = searchFilter.toLowerCase();
          return !q || c.fr.toLowerCase().includes(q) || c.en.toLowerCase().includes(q) || c.sw.toLowerCase().includes(q) || c.iso.toLowerCase().includes(q);
        });
        sel.innerHTML = list.map((c) => `<option value="${c.iso}" ${c.iso === selected.iso ? "selected" : ""}>${c.flag} ${localizedName(c, lang)}</option>`).join("");
        if (list.length === 1) { selected = list[0]; render(); }
      });
    }
    const sel = document.getElementById("don-country-select");
    if (sel) {
      sel.addEventListener("change", (e) => {
        const hit = FEATURED_COUNTRIES.find((c) => c.iso === e.target.value);
        if (hit) { selected = hit; render(); }
      });
    }
    const copyCd = document.getElementById("don-copy-cd");
    if (copyCd) {
      copyCd.addEventListener("click", () => {
        navigator.clipboard?.writeText(DIRECT_SUPPORT_PHONE).catch(() => {});
        showToast(`${t("copied", lang)} ${DIRECT_SUPPORT_PHONE}`);
      });
    }
  };

  render();
}
