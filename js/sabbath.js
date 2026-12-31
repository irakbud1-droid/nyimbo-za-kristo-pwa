/**
 * Exact JavaScript port of Android SabbathCountdown.kt.
 * Biblical Sabbath runs Friday 18:00:00 -> Saturday 18:00:00 local time.
 */
import { t } from "./i18n.js";

export const ONE_VOICE_27_YOUTUBE_URL = "https://www.youtube.com/watch?v=n6UCc_Oxh2s";

export function computeSabbathState(now = new Date()) {
  const day = now.getDay(); // 0=Sun, 5=Fri, 6=Sat
  const hour = now.getHours();
  const inSabbath = (day === 5 && hour >= 18) || (day === 6 && hour < 18);

  if (inSabbath) {
    return { isSabbathActive: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  const target = new Date(now.getTime());
  target.setHours(18, 0, 0, 0);
  let daysToAdd = (5 - day + 7) % 7;
  if (daysToAdd === 0 && hour >= 18) daysToAdd = 7;
  target.setDate(target.getDate() + daysToAdd);

  const diffSecs = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  return {
    isSabbathActive: false,
    days: Math.floor(diffSecs / 86400),
    hours: Math.floor((diffSecs % 86400) / 3600),
    minutes: Math.floor((diffSecs % 3600) / 60),
    seconds: diffSecs % 60,
  };
}

let timerId = null;
let wishIndex = 0;
let flowersPlayedThisSession = false;

export function stopSabbathTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

export function renderSabbathBannerHtml(lang, state = computeSabbathState()) {
  const pad = (n) => String(n).padStart(2, "0");
  if (state.isSabbathActive) {
    const wishes = [t("sabbath_wish_1", lang), t("sabbath_wish_2", lang), t("sabbath_wish_3", lang)];
    return `
      <div class="sabbath-banner active" id="sabbath-banner">
        <div class="sabbath-top">
          <div class="sabbath-title-group">
            <div class="sabbath-icon-circle">✨</div>
            <div class="grow">
              <div class="sabbath-label">${t("sabbath_happy_title", lang)}</div>
              <div class="sabbath-schedule" id="sabbath-wish-text">${wishes[wishIndex % 3]}</div>
            </div>
          </div>
          <span class="book-badge kikuu" style="font-size:10px;">${t("sabbath_schedule_short", lang)}</span>
        </div>
        <div class="sabbath-bottom" id="ov27-banner-btn" role="button" tabindex="0">
          <span class="ov27-badge"><img src="./assets/images/logo_onevoice27.png" alt="OneVoice27" /></span>
          <span class="ov27-caption">Mission for All • YouTube →</span>
        </div>
      </div>
    `;
  }

  return `
    <div class="sabbath-banner" id="sabbath-banner">
      <div class="sabbath-top">
        <div class="sabbath-title-group">
          <div class="sabbath-icon-circle">🌅</div>
          <div class="grow">
            <div class="sabbath-label">${t("sabbath_starts_in", lang)}</div>
            <div class="sabbath-schedule">${t("sabbath_schedule_short", lang)}</div>
          </div>
        </div>
        <div class="sabbath-timers" aria-live="off">
          <div class="timer-box"><div class="timer-val" id="sb-d">${pad(state.days)}</div><div class="timer-unit">${t("unit_days_short", lang)}</div></div>
          <div class="timer-box"><div class="timer-val" id="sb-h">${pad(state.hours)}</div><div class="timer-unit">${t("unit_hours_short", lang)}</div></div>
          <div class="timer-box"><div class="timer-val" id="sb-m">${pad(state.minutes)}</div><div class="timer-unit">${t("unit_minutes_short", lang)}</div></div>
          <div class="timer-box"><div class="timer-val" id="sb-s">${pad(state.seconds)}</div><div class="timer-unit">${t("unit_seconds_short", lang)}</div></div>
        </div>
      </div>
      <div class="sabbath-bottom" id="ov27-banner-btn" role="button" tabindex="0">
        <span class="ov27-badge"><img src="./assets/images/logo_onevoice27.png" alt="OneVoice27" /></span>
        <span class="ov27-caption">Mission for All • OneVoice27 →</span>
      </div>
    </div>
  `;
}

export function bindSabbathBanner(lang, onOpenMission) {
  stopSabbathTimer();
  const pad = (n) => String(n).padStart(2, "0");
  const btn = document.getElementById("ov27-banner-btn");
  if (btn) {
    btn.addEventListener("click", onOpenMission);
    btn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpenMission();
      }
    });
  }

  let tickCount = 0;
  timerId = setInterval(() => {
    const st = computeSabbathState();
    if (st.isSabbathActive) {
      tickCount++;
      if (tickCount % 4 === 0) {
        wishIndex = (wishIndex + 1) % 3;
        const w = document.getElementById("sabbath-wish-text");
        if (w) w.textContent = [t("sabbath_wish_1", lang), t("sabbath_wish_2", lang), t("sabbath_wish_3", lang)][wishIndex];
      }
      return;
    }
    const dEl = document.getElementById("sb-d");
    const hEl = document.getElementById("sb-h");
    const mEl = document.getElementById("sb-m");
    const sEl = document.getElementById("sb-s");
    if (!dEl) return;
    dEl.textContent = pad(st.days);
    hEl.textContent = pad(st.hours);
    mEl.textContent = pad(st.minutes);
    sEl.textContent = pad(st.seconds);
  }, 1000);

  if (computeSabbathState().isSabbathActive && !flowersPlayedThisSession) {
    flowersPlayedThisSession = true;
    playSabbathFlowers();
  }
}

export function playSabbathFlowers() {
  const canvas = document.getElementById("sabbath-flowers");
  if (!canvas) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  canvas.classList.remove("hidden");
  const w = (canvas.width = window.innerWidth);
  const h = (canvas.height = window.innerHeight);
  const ctx = canvas.getContext("2d");
  const colors = ["#FDE68A", "#FBCFE8", "#FFFFFF", "#BAE6FD", "#A7F3D0"];
  const petals = Array.from({ length: 34 }, () => ({
    x: Math.random() * w,
    y: -Math.random() * h * 0.6,
    r: 5 + Math.random() * 6,
    vy: 1.4 + Math.random() * 2.2,
    vx: (Math.random() - 0.5) * 1.1,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.08,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const start = performance.now();
  const durationMs = 5600;

  function frame(now) {
    const elapsed = now - start;
    if (elapsed > durationMs) {
      ctx.clearRect(0, 0, w, h);
      canvas.classList.add("hidden");
      return;
    }
    const alpha = elapsed > durationMs - 1400 ? Math.max(0, (durationMs - elapsed) / 1400) : 1;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = alpha * 0.92;
    for (const p of petals) {
      p.y += p.vy;
      p.x += p.vx + Math.sin(elapsed / 500 + p.rot) * 0.5;
      p.rot += p.vrot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      for (let i = 0; i < 5; i++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.ellipse(p.r * 0.7, 0, p.r * 0.55, p.r * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#E8C15A";
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function openOneVoice27Modal(lang, openModal, closeModal) {
  openModal(`
    <div class="modal-dialog">
      <div class="modal-header">
        <h2>${t("ov27_title", lang)}</h2>
        <button class="icon-btn" data-close-modal aria-label="Close">✕</button>
      </div>
      <div class="modal-body stack" style="align-items:center; text-align:center;">
        <div style="background:#fff; padding:12px 18px; border-radius:14px; border:1px solid var(--gold);">
          <img src="./assets/images/logo_onevoice27.png" alt="OneVoice27" style="height:56px; width:auto;" />
        </div>
        <p style="line-height:1.6; margin:4px 0;">${t("ov27_body", lang)}</p>
        <a href="${ONE_VOICE_27_YOUTUBE_URL}" target="_blank" rel="noopener noreferrer" class="btn btn-navy btn-block" style="text-decoration:none;">
          ▶ ${t("ov27_watch_youtube", lang)}
        </a>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" data-close-modal>${t("close", lang)}</button>
      </div>
    </div>
  `);
}
