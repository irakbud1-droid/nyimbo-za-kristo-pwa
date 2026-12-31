/**
 * Multilingual Bible Speech Formatter + Gemini AI Cloud TTS (Male Orus / Female Sulafat / Duo)
 * + IndexedDB offline WAV caching + native Web Speech API fallback.
 * Exact port of BibleSpeechFormatter.kt & GeminiCloudTtsClient.kt.
 */
import { idbGet, idbSet, Settings } from "./storage.js";

const VOICE_FEMALE = "Sulafat";
const VOICE_MALE = "Orus";
const GEMINI_MODELS = [
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
];

const BOOK_ABBR_RULES = [
  [/\b1\s*(?:Pet|Pie|Pierre)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "1 Petro" : l === "rw" || l === "kin" ? "1 Petero" : l === "en" ? "1 Peter" : "1 Pierre")],
  [/\b2\s*(?:Pet|Pie|Pierre)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "2 Petro" : l === "rw" || l === "kin" ? "2 Petero" : l === "en" ? "2 Peter" : "2 Pierre")],
  [/\b1\s*(?:Cor|Co|Kor)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "1 Wakorintho" : l === "rw" || l === "kin" ? "1 Abakorinto" : l === "en" ? "1 Corinthians" : "1 Corinthiens")],
  [/\b2\s*(?:Cor|Co|Kor)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "2 Wakorintho" : l === "rw" || l === "kin" ? "2 Abakorinto" : l === "en" ? "2 Corinthians" : "2 Corinthiens")],
  [/\b(?:Apoc|Ap|Rev|Ufu|Ibyah)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Ufunuo" : l === "rw" || l === "kin" ? "Ibyahishuwe" : l === "en" ? "Revelation" : "Apocalypse")],
  [/\b(?:Gen|Gn|Mwa|Itang)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Mwanzo" : l === "rw" || l === "kin" ? "Itangiriro" : l === "en" ? "Genesis" : "Genèse")],
  [/\b(?:Exod|Ex|Kut|Kuva)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Kutoka" : l === "rw" || l === "kin" ? "Kuva" : l === "en" ? "Exodus" : "Exode")],
  [/\b(?:Psa|Ps|Zab)\.?(?=\s+\d)/gi, (l) => (l === "sw" || l === "rw" || l === "kin" ? "Zaburi" : l === "en" ? "Psalms" : "Psaume")],
  [/\b(?:Mat|Matt|Mt)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Mathayo" : l === "rw" || l === "kin" ? "Matayo" : l === "en" ? "Matthew" : "Matthieu")],
  [/\b(?:Jn|Yoh)\.?(?=\s+\d)/gi, (l) => (l === "sw" || l === "rw" || l === "kin" ? "Yohana" : l === "en" ? "John" : "Jean")],
  [/\b(?:Rom|Rm|Rum|Abar)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Warumi" : l === "rw" || l === "kin" ? "Abaroma" : l === "en" ? "Romans" : "Romains")],
  [/\b(?:Éph|Eph|Ep|Efe|Abef)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Waefeso" : l === "rw" || l === "kin" ? "Abefeso" : l === "en" ? "Ephesians" : "Éphésiens")],
  [/\b(?:Héb|Heb|Ebr|Abaheb)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Waebrania" : l === "rw" || l === "kin" ? "Abaheburayo" : l === "en" ? "Hebrews" : "Hébreux")],
  [/\b(?:És|Ésa|Isa|Yes)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Isaya" : l === "rw" || l === "kin" ? "Yesaya" : l === "en" ? "Isaiah" : "Ésaïe")],
  [/\b(?:Jér|Jer|Yer)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Yeremia" : l === "rw" || l === "kin" ? "Yeremiya" : l === "en" ? "Jeremiah" : "Jérémie")],
  [/\b(?:Dan|Dn)\.?(?=\s+\d)/gi, (l) => (l === "sw" ? "Danieli" : l === "rw" || l === "kin" ? "Daniyeli" : "Daniel")],
];

const BOOK_NAMES = [
  "Genèse", "Exode", "Lévitique", "Nombres", "Deutéronome", "Josué", "Psaumes", "Psaume",
  "Proverbes", "Ésaïe", "Esaïe", "Jérémie", "Ézéchiel", "Daniel", "Matthieu", "Marc", "Luc",
  "Jean", "Actes", "Romains", "Corinthiens", "Galates", "Éphésiens", "Philippiens", "Colossiens",
  "Thessaloniciens", "Timothée", "Hébreux", "Jacques", "Pierre", "Apocalypse",
  "Mwanzo", "Kutoka", "Zaburi", "Mithali", "Isaya", "Yeremia", "Ezekieli", "Danieli", "Mathayo",
  "Marko", "Luka", "Yohana", "Matendo", "Warumi", "Wakorintho", "Wagalatia", "Waefeso", "Wafilipi",
  "Wakolosai", "Waebrania", "Yakobo", "Petro", "Ufunuo",
  "Itangiriro", "Kuva", "Imigani", "Yesaya", "Yeremiya", "Ezekiyeli", "Daniyeli", "Matayo", "Mariko",
  "Abaroma", "Abakorinto", "Abagalatiya", "Abefeso", "Abafilipi", "Abakolosayi", "Abaheburayo",
  "Petero", "Ibyahishuwe",
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Psalms", "Psalm", "Proverbs",
  "Isaiah", "Jeremiah", "Ezekiel", "Matthew", "Mark", "Luke", "John", "Acts", "Romans",
  "Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians", "Hebrews", "James", "Peter", "Revelation",
].sort((a, b) => b.length - a.length).join("|");

const FULL_REF_REGEX = new RegExp(
  `\\b((?:[123]\\s+)?(?:${BOOK_NAMES}))\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[–—-]\\s*(\\d{1,3})(?::(\\d{1,3}))?|\\s*,\\s*(\\d{1,3}))?`,
  "gi"
);

function formatRefParts(ch, v1, r2, rV, cV, langCode) {
  const norm = String(langCode || "fr").toLowerCase();
  if (norm === "sw") {
    if (rV) return `, sura ya ${ch}, aya ya ${v1} hadi sura ya ${r2}, aya ya ${rV}`;
    if (r2) return `, sura ya ${ch}, aya ya ${v1} hadi ${r2}`;
    if (cV) return `, sura ya ${ch}, aya ya ${v1} na ${cV}`;
    return `, sura ya ${ch}, aya ya ${v1}`;
  }
  if (norm === "rw" || norm === "kin" || norm === "run") {
    // Critical Kinyarwanda rule: ALWAYS "mbere" for chapter/verse 1, NEVER "rimwe"
    const ord = (n) => (String(n) === "1" ? "mbere" : String(n));
    if (rV) return `, igice cya ${ord(ch)}, umurongo wa ${ord(v1)} kugeza ku gice cya ${ord(r2)}, umurongo wa ${ord(rV)}`;
    if (r2) return `, igice cya ${ord(ch)}, umurongo wa ${ord(v1)} kugeza ku wa ${ord(r2)}`;
    if (cV) return `, igice cya ${ord(ch)}, umurongo wa ${ord(v1)} na ${ord(cV)}`;
    return `, igice cya ${ord(ch)}, umurongo wa ${ord(v1)}`;
  }
  if (norm === "en") {
    if (rV) return `, chapter ${ch}, verse ${v1} to chapter ${r2}, verse ${rV}`;
    if (r2) return `, chapter ${ch}, verses ${v1} to ${r2}`;
    if (cV) return `, chapter ${ch}, verses ${v1} and ${cV}`;
    return `, chapter ${ch}, verse ${v1}`;
  }
  if (rV) return `, chapitre ${ch}, verset ${v1} à chapitre ${r2}, verset ${rV}`;
  if (r2) return `, chapitre ${ch}, versets ${v1} à ${r2}`;
  if (cV) return `, chapitre ${ch}, versets ${v1} et ${cV}`;
  return `, chapitre ${ch}, verset ${v1}`;
}

export function expandAdventistNames(text, langCode = "fr") {
  const norm = String(langCode || "fr").toLowerCase();
  let s = String(text || "");
  if (norm === "sw" || norm === "rw" || norm === "kin" || norm === "run") {
    s = s.replace(/\bEllen\s+G\.?\s+White\b/gi, "Elen Ji Wayiti");
    s = s.replace(/\bE\.?\s*G\.?\s*(?:White|W\.?)(?=\s|$|[,.;:!?'"”»)\]])/gi, "Elen Ji Wayiti");
  } else if (norm === "fr") {
    s = s.replace(/\bEllen\s+G\.?\s+White\b/gi, "Ellen Gé Waïte");
    s = s.replace(/\bE\.?\s*G\.?\s*(?:White|W\.?)(?=\s|$|[,.;:!?'"”»)\]])/gi, "Ellen Gé Waïte");
  } else {
    s = s.replace(/\bEllen\s+G\.?\s+White\b/gi, "Ellen G White");
    s = s.replace(/\bE\.?\s*G\.?\s*(?:White|W\.?)(?=\s|$|[,.;:!?'"”»)\]])/gi, "Ellen G White");
  }
  return s;
}

export function formatForSpeech(text, langCode = "fr") {
  const norm = String(langCode || "fr").toLowerCase();
  let out = String(text || "").replace(/\s*#\s*/g, " ").trim();
  for (const [rx, fn] of BOOK_ABBR_RULES) {
    out = out.replace(rx, fn(norm));
  }
  out = out.replace(FULL_REF_REGEX, (_, book, ch, v1, r2, rV, cV) => {
    return `${book}${formatRefParts(ch, v1, r2, rV, cV, norm)}`;
  });
  out = expandAdventistNames(out, norm);
  if (norm === "rw" || norm === "kin" || norm === "run") {
    out = out.replace(/\b(igice\s+cya|ku\s+gice\s+cya|umurongo\s+wa|ku\s+wa)\s+1\b/gi, "$1 mbere");
  }
  return out;
}

export function pcm16Base64ToWavBlob(b64, sampleRate = 24000) {
  const binStr = atob(b64);
  const pcmLen = binStr.length;
  const buf = new ArrayBuffer(44 + pcmLen);
  const view = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcmLen, true);
  const bytes = new Uint8Array(buf, 44);
  for (let i = 0; i < pcmLen; i++) bytes[i] = binStr.charCodeAt(i);
  return new Blob([buf], { type: "audio/wav" });
}

export async function generateOrLoadGeminiWav(cacheKey, text, langCode, voiceMode) {
  const cached = await idbGet("ai_audio", cacheKey);
  if (cached instanceof Blob && cached.size > 100) return { blob: cached, fromCache: true };

  const apiKey = Settings.getGeminiKey();
  if (!apiKey) throw new Error("NO_API_KEY");

  const norm = String(langCode || "fr").toLowerCase();
  const langLabel = norm === "sw" ? "Swahili" : (norm === "rw" || norm === "kin") ? "Kinyarwanda" : norm === "en" ? "English" : "French";
  const cleaned = formatForSpeech(text, norm).slice(0, 3200);

  let prompt;
  let speechConfig;
  if (voiceMode === "DUO") {
    const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
    const script = sentences.map((s, i) => `${i % 2 === 0 ? "Speaker1" : "Speaker2"}: ${s}`).join("\n");
    prompt = `Read the exact ${langLabel} passage word-for-word as a warm, calm conversation between Speaker1 (man) and Speaker2 (gentle woman). Brief natural pauses at punctuation:\n\n${script}`;
    speechConfig = {
      multiSpeakerVoiceConfig: {
        speakerVoiceConfigs: [
          { speaker: "Speaker1", voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_MALE } } },
          { speaker: "Speaker2", voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE_FEMALE } } },
        ],
      },
    };
  } else {
    const vName = voiceMode === "FEMALE" ? VOICE_FEMALE : VOICE_MALE;
    const desc = voiceMode === "FEMALE" ? "calm, gentle female narrator" : "warm, clear male narrator";
    prompt = `Read the following ${langLabel} passage word-for-word smoothly with a ${desc} voice, keeping brief natural pauses at punctuation and pronouncing numbers and biblical references faithfully:\n\n${cleaned}`;
    speechConfig = {
      voiceConfig: { prebuiltVoiceConfig: { voiceName: vName } },
    };
  }

  let lastErr = null;
  for (const model of GEMINI_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig },
        }),
      });
      if (!res.ok) {
        lastErr = new Error(`Gemini HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      const b64 = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64) throw new Error("Empty Gemini audio response");
      const wavBlob = pcm16Base64ToWavBlob(b64, 24000);
      await idbSet("ai_audio", cacheKey, wavBlob);
      return { blob: wavBlob, fromCache: false };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("Gemini TTS unavailable");
}

export function stopBrowserSpeech() {
  try {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch {}
}

export function pickBrowserVoice(langCode, gender = "FEMALE") {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const norm = String(langCode || "fr").toLowerCase();
  const targetPrefix = norm === "sw" ? "sw" : norm === "en" ? "en" : (norm === "rw" || norm === "kin") ? "rw" : "fr";
  const matches = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(targetPrefix));
  const pool = matches.length ? matches : voices;
  const femaleHint = /female|woman|amélie|hortense|denise|julie|siri|zira|samantha|victoria|karen|audrey/i;
  const maleHint = /male|man|thomas|paul|henri|daniel|alex|david|oliver|remy/i;
  if (gender === "FEMALE") return pool.find((v) => femaleHint.test(v.name)) || pool[0] || null;
  return pool.find((v) => maleHint.test(v.name)) || pool[pool.length - 1] || null;
}

export function speakElementsWithSync(elements, langCode, voiceMode, callbacks = {}) {
  if (!("speechSynthesis" in window)) {
    callbacks.onError?.("Web Speech API unavailable");
    return { cancel: () => {} };
  }
  stopBrowserSpeech();
  let cancelled = false;
  let idx = 0;

  const clearHighlight = () => {
    elements.forEach((el) => el.classList.remove("tts-active"));
  };

  const next = () => {
    if (cancelled || idx >= elements.length) {
      clearHighlight();
      callbacks.onEnd?.();
      return;
    }
    const el = elements[idx];
    clearHighlight();
    el.classList.add("tts-active");
    el.scrollIntoView({ behavior: "smooth", block: "center" });

    const text = formatForSpeech(el.textContent || "", langCode);
    if (!text) { idx++; next(); return; }

    const utt = new SpeechSynthesisUtterance(text);
    const gender = voiceMode === "DUO" ? (idx % 2 === 0 ? "MALE" : "FEMALE") : voiceMode;
    const voice = pickBrowserVoice(langCode, gender);
    if (voice) utt.voice = voice;
    utt.lang = langCode === "sw" ? "sw-KE" : langCode === "en" ? "en-US" : "fr-FR";
    utt.rate = 0.96;
    utt.pitch = gender === "FEMALE" ? 1.05 : 0.94;
    utt.onend = () => {
      if (cancelled) return;
      idx++;
      setTimeout(next, 140);
    };
    utt.onerror = () => {
      if (cancelled) return;
      idx++;
      next();
    };
    window.speechSynthesis.speak(utt);
  };

  next();
  return {
    cancel: () => {
      cancelled = true;
      stopBrowserSpeech();
      clearHighlight();
    },
  };
}
