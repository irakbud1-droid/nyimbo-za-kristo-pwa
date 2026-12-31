/**
 * Ultra-crisp 1440×2560 HTML5 Canvas ornate hymn poster generator
 * matching Android utils/HymnShareHelper.kt (hymn_share_frame.png).
 */
import { t } from "./i18n.js";

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.kwetupazuritech.nyimbozakristo";

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || "").trim().split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateHymnPosterBlob(hymn, lang = "fr") {
  const W = 1440;
  const H = 2560;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  try {
    const frame = await loadImage("./assets/images/hymn_share_frame.png");
    ctx.drawImage(frame, 0, 0, W, H);
  } catch {}

  const cx = W / 2;
  const headerW = W * 0.68;
  const lyricsW = W * 0.80;
  const topY = H * 0.148;
  const bottomSafeY = H * 0.935;

  const royalBlue = "#0A2E73";
  const royalDeep = "#061F54";
  const goldDark = "#8F5500";
  const goldLine = "#D4A12A";
  const charcoal = "#0B1220";
  const subtitleColor = "#223656";

  let currY = topY;

  // 1. Title
  const rawTitle = String(hymn.title || "").trim();
  const titleSize = rawTitle.length > 42 ? 48 : rawTitle.length > 28 ? 56 : 64;
  ctx.font = `700 ${titleSize}px Georgia, "Playfair Display", serif`;
  ctx.fillStyle = royalDeep;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const titleLines = wrapTextLines(ctx, rawTitle, headerW);
  for (const line of titleLines) {
    ctx.fillText(line, cx, currY);
    currY += titleSize * 1.12;
  }
  currY += 10;

  // English subtitle
  if (hymn.englishTitle && hymn.englishTitle.trim()) {
    ctx.font = `italic 700 31px Georgia, serif`;
    ctx.fillStyle = subtitleColor;
    const engLines = wrapTextLines(ctx, `(${hymn.englishTitle.trim()})`, headerW);
    for (const line of engLines) {
      ctx.fillText(line, cx, currY);
      currY += 36;
    }
    currY += 12;
  }

  // 2. Metadata pills
  const badgeH = 52;
  const badgeGap = 16;
  ctx.font = `700 26px Roboto, Arial, sans-serif`;
  const badges = [
    { text: `Kitabu Kikuu № ${hymn.id}`, bg: royalBlue, border: "#E2B33C" },
  ];
  if (hymn.kitabuKidogoId && String(hymn.kitabuKidogoId) !== "-1") {
    badges.push({ text: `Kitabu Kidogo № ${hymn.kitabuKidogoId}`, bg: "#9E5E00", border: "#F2C94C" });
  }
  if (hymn.musicalKey && hymn.musicalKey !== "None") {
    badges.push({ text: `♪ Key: ${hymn.musicalKey}`, bg: "#1B3B6F", border: "#7EA8E8" });
  }
  const measured = badges.map((b) => ({ ...b, w: ctx.measureText(b.text).width + 44 }));
  const totalW = measured.reduce((acc, b) => acc + b.w, 0) + badgeGap * (measured.length - 1);
  let bx = cx - totalW / 2;
  const rows = [];
  if (totalW > lyricsW * 0.94 && measured.length > 2) {
    rows.push(measured.slice(0, 2));
    rows.push(measured.slice(2));
  } else {
    rows.push(measured);
  }
  for (const row of rows) {
    const rw = row.reduce((a, b) => a + b.w, 0) + badgeGap * (row.length - 1);
    bx = cx - rw / 2;
    for (const b of row) {
      drawRoundedRect(ctx, bx, currY, b.w, badgeH, 26);
      ctx.fillStyle = b.bg;
      ctx.fill();
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = b.border;
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(b.text, bx + b.w / 2, currY + badgeH / 2 + 1);
      bx += b.w + badgeGap;
    }
    currY += badgeH + 12;
  }

  // Ornamental divider
  currY += 6;
  ctx.strokeStyle = goldLine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 210, currY);
  ctx.lineTo(cx - 18, currY);
  ctx.moveTo(cx + 18, currY);
  ctx.lineTo(cx + 210, currY);
  ctx.stroke();
  ctx.fillStyle = goldLine;
  ctx.beginPath();
  ctx.moveTo(cx, currY - 9);
  ctx.lineTo(cx + 9, currY);
  ctx.lineTo(cx, currY + 9);
  ctx.lineTo(cx - 9, currY);
  ctx.closePath();
  ctx.fill();
  currY += 24;

  const headerBottomY = currY;
  const hasAuthor = Boolean(hymn.author && hymn.author.trim());
  const authorH = hasAuthor ? 66 : 0;
  const storePillH = 48;
  const footerH = (hasAuthor ? authorH + 14 : 0) + storePillH;
  const footerTopY = bottomSafeY - footerH;
  const availH = Math.max(450, footerTopY - headerBottomY - 18);

  const strophePrefix = t("strophe_label", lang);
  const chorusTitle = `— ${t("chorus_label", lang)} —`;
  const verses = Array.isArray(hymn.verses) ? hymn.verses : [];

  // 3. Auto-fit lyrics size
  let chosenSize = 22;
  let chosenLineH = 26;
  let chosenGap = 12;
  let chosenBlocks = [];
  let totalLyricsH = 0;

  for (let size = 60; size >= 20; size -= 1.5) {
    const lineMult = size >= 42 ? 1.2 : size >= 30 ? 1.15 : 1.1;
    const lineH = size * lineMult;
    const vSpace = Math.max(8, Math.min(24, size * 0.54));
    const tagSize = Math.max(21, size * 0.9);
    let tot = 0;
    const blocks = [];
    for (const v of verses) {
      ctx.font = v.isChorus
        ? `italic 700 ${size}px Georgia, serif`
        : `${size < 34 ? 700 : 500} ${size}px Georgia, serif`;
      const lines = wrapTextLines(ctx, v.text, lyricsW * 0.95);
      const pad = v.isChorus ? 26 : 0;
      const bh = tagSize * 1.28 + 6 + lines.length * lineH + pad;
      blocks.push({ verse: v, lines, bh, tagSize });
      tot += bh + vSpace;
    }
    chosenSize = size;
    chosenLineH = lineH;
    chosenGap = vSpace;
    chosenBlocks = blocks;
    totalLyricsH = tot;
    if (tot <= availH) break;
  }

  // 4. Draw lyrics
  let vy = headerBottomY + Math.max(0, (availH - totalLyricsH) / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const blk of chosenBlocks) {
    const isC = blk.verse.isChorus;
    if (isC) {
      const rx = cx - lyricsW * 0.49;
      drawRoundedRect(ctx, rx, vy - 6, lyricsW * 0.98, blk.bh, 20);
      ctx.fillStyle = "#EAF6EE";
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#2E7D32";
      ctx.stroke();
      vy += 6;
    }

    ctx.font = isC
      ? `italic 700 ${blk.tagSize}px Georgia, serif`
      : `700 ${blk.tagSize}px Georgia, serif`;
    ctx.fillStyle = isC ? "#145A32" : goldDark;
    ctx.fillText(isC ? chorusTitle : `${strophePrefix} ${blk.verse.id}`, cx, vy);
    vy += blk.tagSize * 1.28 + 6;

    ctx.font = isC
      ? `italic 700 ${chosenSize}px Georgia, serif`
      : `${chosenSize < 34 ? 700 : 500} ${chosenSize}px Georgia, serif`;
    ctx.fillStyle = isC ? "#0D4726" : charcoal;
    for (const ln of blk.lines) {
      ctx.fillText(ln, cx, vy);
      vy += chosenLineH;
    }
    vy += (isC ? 20 : 0) + chosenGap;
  }

  // 5. Author & Official Store Footer
  let fy = footerTopY;
  if (hasAuthor) {
    ctx.font = `italic 700 28px Georgia, serif`;
    const aText = `${t("author_label", lang)} : ${hymn.author.trim()}`;
    const aw = Math.min(W * 0.72, Math.max(280, ctx.measureText(aText).width + 58));
    drawRoundedRect(ctx, cx - aw / 2, fy, aw, authorH, 24);
    ctx.fillStyle = "#EBF2FC";
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = royalBlue;
    ctx.stroke();
    ctx.fillStyle = royalDeep;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(aText, cx, fy + authorH / 2 + 1);
    fy += authorH + 14;
  }

  const storeText = "Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato";
  ctx.font = `700 22px Roboto, Arial, sans-serif`;
  const sw = Math.min(W * 0.86, ctx.measureText(storeText).width + 58);
  drawRoundedRect(ctx, cx - sw / 2, fy, sw, storePillH, 24);
  ctx.fillStyle = royalBlue;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#E2B33C";
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(storeText, cx, fy + storePillH / 2 + 1);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png", 1.0));
}

export function buildHymnShareText(hymn, lang = "fr") {
  const lines = [];
  lines.push("🎶 NYIMBO ZA KRISTO KITABU KIKUU & SHULE YA SABATO");
  if (hymn.kitabuKidogoId && String(hymn.kitabuKidogoId) !== "-1") {
    lines.push(`Kitabu Kikuu № ${hymn.id} | Kitabu Kidogo № ${hymn.kitabuKidogoId}`);
  } else {
    lines.push(`Kitabu Kikuu № ${hymn.id}`);
  }
  lines.push(`✨ ${hymn.title}${hymn.englishTitle ? ` (${hymn.englishTitle})` : ""}`);
  if (hymn.musicalKey && hymn.musicalKey !== "None") {
    lines.push(`🎼 Key: ${hymn.musicalKey}`);
  }
  lines.push("");
  for (const v of hymn.verses || []) {
    if (v.isChorus) {
      lines.push(`[${t("chorus_label", lang)}]`);
      lines.push(String(v.text || "").trim());
    } else {
      lines.push(`${t("strophe_label", lang)} ${v.id}`);
      lines.push(String(v.text || "").trim());
    }
    lines.push("");
  }
  if (hymn.author && hymn.author.trim()) {
    lines.push(`✍️ ${t("author_label", lang)} : ${hymn.author.trim()}`);
    lines.push("");
  }
  lines.push(`📲 Google Play : ${PLAY_STORE_URL}`);
  return lines.join("\n");
}
