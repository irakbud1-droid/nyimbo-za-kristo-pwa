/**
 * Exact JavaScript port of Android utils/HymnSearchHelper.kt & DualBookHymnMatcher.
 * Guarantees simultaneous Kitabu Kikuu & Kitabu Kidogo search ranking parity (ranks 0..6).
 */

export function parseKidogoId(id) {
  if (!id) return 9999;
  const clean = String(id).trim();
  const digits = clean.replace(/[^0-9]/g, "");
  const letters = clean.replace(/[^A-Za-z]/g, "");
  const baseVal = digits ? parseFloat(digits) : 9999;
  const letterOffset = letters ? (letters[0].toUpperCase().charCodeAt(0) - 65 + 1) * 0.01 : 0;
  return baseVal + letterOffset;
}

export function buildSnippet(rawText, query, maxLen = 65) {
  const clean = String(rawText || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const idx = clean.toLowerCase().indexOf(String(query || "").toLowerCase());
  if (idx < 0) return clean.slice(0, maxLen - 1).trimEnd() + "…";
  const half = Math.max(10, Math.floor((maxLen - query.length) / 2));
  const start = Math.max(0, idx - half);
  const end = Math.min(clean.length, start + maxLen);
  return (start > 0 ? "…" : "") + clean.slice(start, end).trim() + (end < clean.length ? "…" : "");
}

export function matchHymn(hymn, rawQuery, preferKidogoExact = false) {
  const q = String(rawQuery || "").trim();
  if (!q) return { hymn, rank: 0, snippet: null };

  const ql = q.toLowerCase();
  const idStr = String(hymn.id);
  const kdRaw = hymn.kitabuKidogoId != null ? String(hymn.kitabuKidogoId).trim() : "";
  const kidogoStr = kdRaw && kdRaw !== "-1" ? kdRaw : "";
  const kdl = kidogoStr.toLowerCase();

  const exactKikuu = idStr === q;
  const exactKidogo = Boolean(kidogoStr && kdl === ql);
  const startsKikuu = idStr.startsWith(q);
  const startsKidogo = Boolean(kidogoStr && kdl.startsWith(ql));
  const containsKikuu = idStr.includes(q);
  const containsKidogo = Boolean(kidogoStr && kdl.includes(ql));

  const titleMatch =
    String(hymn.title || "").toLowerCase().includes(ql) ||
    String(hymn.englishTitle || "").toLowerCase().includes(ql);

  const exactPrimary = preferKidogoExact ? exactKidogo : exactKikuu;
  const exactSecondary = preferKidogoExact ? exactKikuu : exactKidogo;

  if (exactPrimary) return { hymn, rank: 0, snippet: null };
  if (exactSecondary) return { hymn, rank: 1, snippet: null };
  if (startsKikuu || startsKidogo) return { hymn, rank: 2, snippet: null };
  if (titleMatch) return { hymn, rank: 3, snippet: null };
  if (containsKikuu || containsKidogo) return { hymn, rank: 4, snippet: null };

  // Exact substring inside any verse
  const verses = Array.isArray(hymn.verses) ? hymn.verses : [];
  const exactVerse = verses.find((v) => String(v.text || "").toLowerCase().includes(ql));
  if (exactVerse) {
    return { hymn, rank: 5, snippet: buildSnippet(exactVerse.text, q) };
  }

  // Multi-word AND search across title + englishTitle + all verses
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length >= 2) {
    const combined = [
      hymn.title || "",
      hymn.englishTitle || "",
      ...verses.map((v) => v.text || ""),
    ].join(" ").toLowerCase();
    if (tokens.every((tok) => combined.includes(tok.toLowerCase()))) {
      const sv = verses.find((v) => {
        const vt = String(v.text || "").toLowerCase();
        return tokens.some((tok) => vt.includes(tok.toLowerCase()));
      });
      let snippet = null;
      if (sv) {
        const mt = tokens.find((tok) => String(sv.text || "").toLowerCase().includes(tok.toLowerCase())) || tokens[0];
        snippet = buildSnippet(sv.text, mt);
      }
      return { hymn, rank: 5, snippet };
    }
  }

  // Author fallback
  if (String(hymn.author || "").toLowerCase().includes(ql)) {
    return { hymn, rank: 6, snippet: String(hymn.author).trim() };
  }

  return null;
}

export function matchDualBookNumber(hymns, rawInput) {
  const q = String(rawInput || "").trim();
  if (!q) return { kikuuExact: null, kidogoMatches: [], hasAny: false };

  const ql = q.toLowerCase();
  const isDigitsOnly = /^\d+$/.test(q);
  const kikuuExact = isDigitsOnly ? hymns.find((h) => h.id === Number(q)) || null : null;

  const exactKidogo = hymns.filter((h) => {
    const kd = h.kitabuKidogoId != null ? String(h.kitabuKidogoId).trim() : "";
    return kd && kd !== "-1" && kd.toLowerCase() === ql;
  });

  const letterVariantKidogo = isDigitsOnly
    ? hymns
        .filter((h) => {
          const kd = h.kitabuKidogoId != null ? String(h.kitabuKidogoId).trim() : "";
          return (
            kd &&
            kd !== "-1" &&
            kd.length > q.length &&
            kd.toLowerCase().startsWith(ql) &&
            /[a-zA-Z]/.test(kd[q.length])
          );
        })
        .slice(0, 2)
    : [];

  const seen = new Set();
  const kidogoMatches = [];
  for (const h of [...exactKidogo, ...letterVariantKidogo]) {
    if (!seen.has(h.id)) {
      seen.add(h.id);
      kidogoMatches.push(h);
    }
  }

  return {
    kikuuExact,
    kidogoMatches,
    hasAny: Boolean(kikuuExact) || kidogoMatches.length > 0,
  };
}
