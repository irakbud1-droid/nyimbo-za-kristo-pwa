/**
 * Persistent storage layer (localStorage for small prefs/stats + IndexedDB for
 * Sabbath School offline lessons, highlights, notes, Gemini AI WAV audio blobs, and PPTX/PDF caches).
 */

const DB_NAME = "nzk_pwa_db";
const DB_VERSION = 1;

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("ai_audio")) db.createObjectStore("ai_audio");
      if (!db.objectStoreNames.contains("ss_cache")) db.createObjectStore("ss_cache");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

export async function idbGet(storeName, key) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbSet(storeName, key, val) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbKeys(storeName) {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

export const Settings = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(`nzk_${key}`);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  },
  set(key, val) {
    try {
      localStorage.setItem(`nzk_${key}`, String(val));
    } catch {}
  },
  getBool(key, fallback) {
    const v = Settings.get(key, null);
    if (v === null) return fallback;
    return v === "true";
  },
  getNum(key, fallback) {
    const v = Number(Settings.get(key, fallback));
    return Number.isFinite(v) ? v : fallback;
  },
  getTheme: () => Settings.get("theme", "system"),
  setTheme: (v) => Settings.set("theme", v),
  getLang: () => Settings.get("lang", "fr"),
  setLang: (v) => Settings.set("lang", v),
  getFontFamily: () => Settings.get("font", "Serif"),
  setFontFamily: (v) => Settings.set("font", v),
  getFontSize: () => Settings.getNum("font_size", 20),
  setFontSize: (v) => Settings.set("font_size", v),
  getTextBold: () => Settings.getBool("text_bold", true),
  setTextBold: (v) => Settings.set("text_bold", v),
  getTextItalic: () => Settings.getBool("text_italic", false),
  setTextItalic: (v) => Settings.set("text_italic", v),
  getGeminiKey: () => Settings.get("gemini_key", ""),
  setGeminiKey: (v) => Settings.set("gemini_key", v.trim()),
  getGeminiProxy: () => Settings.get("gemini_proxy", ""),
  setGeminiProxy: (v) => Settings.set("gemini_proxy", v.trim()),
  getSsLang: () => Settings.get("ss_lang", ""),
  setSsLang: (v) => Settings.set("ss_lang", v),
  getPptLang: () => Settings.get("ppt_lang", ""),
  setPptLang: (v) => Settings.set("ppt_lang", v),
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const StatsStore = {
  getFavorites() {
    return new Set(readJson("nzk_favorites", []));
  },
  toggleFavorite(id) {
    const favs = StatsStore.getFavorites();
    const numId = Number(id);
    if (favs.has(numId)) favs.delete(numId);
    else favs.add(numId);
    writeJson("nzk_favorites", Array.from(favs));
    return favs.has(numId);
  },
  getHistory() {
    return readJson("nzk_history", []);
  },
  recordHymnRead(id) {
    const numId = Number(id);
    const hist = StatsStore.getHistory().filter((x) => x !== numId);
    hist.unshift(numId);
    writeJson("nzk_history", hist.slice(0, 50));

    const counts = readJson("nzk_play_counts", {});
    counts[numId] = (counts[numId] || 0) + 1;
    writeJson("nzk_play_counts", counts);

    const total = Number(localStorage.getItem("nzk_total_reads") || 0) + 1;
    localStorage.setItem("nzk_total_reads", String(total));

    StatsStore._touchStreak();
  },
  _touchStreak() {
    const today = todayKey();
    const last = localStorage.getItem("nzk_last_active_day") || "";
    let streak = Number(localStorage.getItem("nzk_streak_days") || 0);
    if (last === today) return;
    const yesterday = new Date(Date.now() - 86400000);
    const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
    streak = last === yKey ? streak + 1 : 1;
    localStorage.setItem("nzk_last_active_day", today);
    localStorage.setItem("nzk_streak_days", String(streak));
  },
  recordSsDay(dayKey) {
    const days = new Set(readJson("nzk_ss_days", []));
    days.add(dayKey);
    writeJson("nzk_ss_days", Array.from(days));
    StatsStore._touchStreak();
  },
  recordSsAudio() {
    const n = Number(localStorage.getItem("nzk_ss_audio_count") || 0) + 1;
    localStorage.setItem("nzk_ss_audio_count", String(n));
  },
  recordPptView(deckId) {
    const list = new Set(readJson("nzk_ppt_viewed", []));
    list.add(deckId);
    writeJson("nzk_ppt_viewed", Array.from(list));
  },
  getSummary(hymns) {
    const counts = readJson("nzk_play_counts", {});
    const totalReads = Number(localStorage.getItem("nzk_total_reads") || 0);
    const uniqueRead = Object.keys(counts).filter((k) => counts[k] > 0).length;
    const favs = StatsStore.getFavorites();
    const ssDays = readJson("nzk_ss_days", []);
    const ssAudio = Number(localStorage.getItem("nzk_ss_audio_count") || 0);
    const pptViewed = readJson("nzk_ppt_viewed", []);
    const notesMap = readJson("nzk_ss_notes", {});
    const hlMap = readJson("nzk_ss_highlights", {});
    const notesCount = Object.values(notesMap).filter((v) => String(v || "").trim().length > 0).length;
    let hlCount = 0;
    for (const dayHl of Object.values(hlMap)) {
      if (dayHl && typeof dayHl === "object") hlCount += Object.keys(dayHl).length;
    }

    const hymnById = new Map(hymns.map((h) => [h.id, h]));
    const topHymns = Object.entries(counts)
      .map(([idStr, playCount]) => {
        const h = hymnById.get(Number(idStr));
        return h ? { id: h.id, title: h.title, kidogoId: h.kitabuKidogoId, playCount } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.playCount - a.playCount)
      .slice(0, 10);

    return {
      totalReads,
      uniqueRead,
      totalCatalog: hymns.length,
      favoritesCount: favs.size,
      streakDays: Number(localStorage.getItem("nzk_streak_days") || 0),
      ssDaysCount: ssDays.length,
      ssAudioCount: ssAudio,
      pptViewedCount: pptViewed.length,
      notesCount,
      highlightsCount: hlCount,
      topHymns,
    };
  },
};

export const NotesStore = {
  getNote(key) {
    const all = readJson("nzk_ss_notes", {});
    return all[key] || "";
  },
  setNote(key, val) {
    const all = readJson("nzk_ss_notes", {});
    all[key] = val;
    writeJson("nzk_ss_notes", all);
  },
  getHighlights(dayKey) {
    const all = readJson("nzk_ss_highlights", {});
    return all[dayKey] || {};
  },
  setHighlight(dayKey, paraIdx, color) {
    const all = readJson("nzk_ss_highlights", {});
    if (!all[dayKey]) all[dayKey] = {};
    if (!color) delete all[dayKey][paraIdx];
    else all[dayKey][paraIdx] = color;
    writeJson("nzk_ss_highlights", all);
  },
};
