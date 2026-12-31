/**
 * Service Worker — Nyimbo za Kristo Kitabu Kikuu & Shule ya Sabato v1.0.20
 * Strategy:
 *  - Pre-cache core app shell + 426 hymns DB + PDF.js + icons (~2 MiB) for instant offline launch
 *  - Progressive runtime cache for played .m4a audio (with HTTP Range support for iOS Safari) & viewed .pdf
 *  - Network-first with cache fallback for /api/proxy (Adventech / Fustero)
 *  - On-demand batch download ("Tout télécharger hors-ligne") triggered from Settings
 */

const CACHE_CORE = "nzk-core-v1.0.20";
const CACHE_MEDIA = "nzk-media-v1.0.20";
const CACHE_API = "nzk-api-v1.0.20";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/theme.css",
  "./js/i18n.js",
  "./js/storage.js",
  "./js/search.js",
  "./js/sabbath.js",
  "./js/poster.js",
  "./js/speech.js",
  "./js/pdfViewer.js",
  "./js/sabbathSchool.js",
  "./js/powerpoint.js",
  "./js/donations.js",
  "./js/correction.js",
  "./js/app.js",
  "./vendor/pdfjs/pdf.min.mjs",
  "./vendor/pdfjs/pdf.worker.min.mjs",
  "./assets/hymns_db.json",
  "./assets/audio_manifest.json",
  "./assets/pdf_manifest.json",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon-32.png",
  "./assets/images/app_brand_icon.png",
  "./assets/images/hymn_share_frame.png",
  "./assets/images/logo_eds.png",
  "./assets/images/logo_onevoice27.png",
  "./assets/images/logo_op_africell.png",
  "./assets/images/logo_op_airtel.png",
  "./assets/images/logo_op_card.png",
  "./assets/images/logo_op_ecocash.png",
  "./assets/images/logo_op_halopesa.png",
  "./assets/images/logo_op_lumicash.png",
  "./assets/images/logo_op_movitel.png",
  "./assets/images/logo_op_mpesa.png",
  "./assets/images/logo_op_mtn.png",
  "./assets/images/logo_op_orange.png",
  "./assets/images/logo_op_tigo.png",
  "./assets/images/logo_op_visa_mc.png",
  "./assets/images/logo_op_vodacom.png",
];

let cancelBatch = false;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_CORE).then(async (cache) => {
      await Promise.all(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })).catch((err) => {
            console.warn("[SW] Precache skipped:", url, err);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([CACHE_CORE, CACHE_MEDIA, CACHE_API]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/**
 * Respond to HTTP Range requests from a full cached Response (critical for iOS Safari <audio>!).
 */
async function serveRangeFromCache(request, cached) {
  const rangeHeader = request.headers.get("range");
  if (!rangeHeader) return cached;
  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
  if (!match) return cached;
  const start = parseInt(match[1], 10);
  const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
  if (Number.isNaN(start) || start >= total || end < start) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  }
  const sliced = buf.slice(start, end + 1);
  return new Response(sliced, {
    status: 206,
    statusText: "Partial Content",
    headers: {
      "Content-Type": cached.headers.get("Content-Type") || "audio/mp4",
      "Content-Range": `bytes ${start}-${end}/${total}`,
      "Accept-Ranges": "bytes",
      "Content-Length": String(sliced.byteLength),
    },
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. API proxy (Adventech / Fustero) -> Network-first with cache fallback
  if (url.pathname.startsWith("/api/proxy")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_API);
        try {
          const fresh = await fetch(request);
          if (fresh && fresh.status === 200) {
            cache.put(request, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(JSON.stringify({ error: "offline" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
      })()
    );
    return;
  }

  // 2. Hymnal Audio (.m4a) & Sheet Music (.pdf) -> Cache-first with iOS Range support
  if (url.pathname.includes("/assets/audio/") || url.pathname.includes("/assets/pdf/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_MEDIA);
        const canonicalKey = new Request(url.origin + url.pathname);
        const cached = await cache.match(canonicalKey);
        if (cached) {
          return serveRangeFromCache(request, cached);
        }
        try {
          // Always fetch full resource to cache cleanly when no cache exists yet
          if (url.pathname.includes("/assets/audio/") && request.headers.has("range")) {
            const fullRes = await fetch(canonicalKey);
            if (fullRes.status === 200) {
              cache.put(canonicalKey, fullRes.clone()).catch(() => {});
              return serveRangeFromCache(request, fullRes);
            }
            return fetch(request);
          }
          const res = await fetch(request);
          if (res.status === 200) {
            cache.put(canonicalKey, res.clone()).catch(() => {});
          }
          return res;
        } catch {
          return new Response("Offline", { status: 503 });
        }
      })()
    );
    return;
  }

  // 3. Core app shell -> Stale-While-Revalidate / Cache-first
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_CORE);
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) {
        // Soft background refresh when online
        fetch(request)
          .then((fresh) => {
            if (fresh && fresh.status === 200) cache.put(request, fresh.clone()).catch(() => {});
          })
          .catch(() => {});
        return cached;
      }
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.status === 200) {
          cache.put(request, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        if (request.mode === "navigate") {
          const fallback = await cache.match("./index.html");
          if (fallback) return fallback;
        }
        return new Response("Offline", { status: 503 });
      }
    })()
  );
});

async function broadcast(msg) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
  for (const c of clients) c.postMessage(msg);
}

async function computeCacheStats() {
  const mediaCache = await caches.open(CACHE_MEDIA);
  const apiCache = await caches.open(CACHE_API);
  const mediaKeys = await mediaCache.keys();
  const apiKeys = await apiCache.keys();
  let audioCached = 0;
  let pdfCached = 0;
  for (const req of mediaKeys) {
    if (req.url.includes("/assets/audio/")) audioCached++;
    else if (req.url.includes("/assets/pdf/")) pdfCached++;
  }
  return { audioCached, pdfCached, apiCached: apiKeys.length };
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "GET_CACHE_STATS") {
    event.waitUntil(
      computeCacheStats().then((stats) => {
        if (event.source) event.source.postMessage({ type: "CACHE_STATS", ...stats });
      })
    );
  } else if (data.type === "CANCEL_BATCH") {
    cancelBatch = true;
  } else if (data.type === "CLEAR_MEDIA_CACHE") {
    event.waitUntil(
      Promise.all([caches.delete(CACHE_MEDIA), caches.delete(CACHE_API)])
        .then(() => computeCacheStats())
        .then((stats) => broadcast({ type: "CACHE_CLEARED", ...stats }))
    );
  } else if (data.type === "CACHE_ALL_MEDIA") {
    cancelBatch = false;
    event.waitUntil(
      (async () => {
        const mediaCache = await caches.open(CACHE_MEDIA);
        const audioIds = Array.isArray(data.audioIds) ? data.audioIds : [];
        const pdfIds = Array.isArray(data.pdfIds) ? data.pdfIds : [];
        const tasks = [
          ...audioIds.map((id) => `./assets/audio/a${id}.m4a`),
          ...pdfIds.map((id) => `./assets/pdf/${id}.pdf`),
        ];
        const total = tasks.length;
        let done = 0;
        let failed = 0;
        const concurrency = 4;
        let cursor = 0;

        async function worker() {
          while (cursor < total && !cancelBatch) {
            const idx = cursor++;
            const rel = tasks[idx];
            const key = new Request(new URL(rel, self.location.href).href);
            try {
              const hit = await mediaCache.match(key);
              if (!hit) {
                const res = await fetch(key);
                if (res.ok) await mediaCache.put(key, res);
                else failed++;
              }
            } catch {
              failed++;
            }
            done++;
            if (done % 6 === 0 || done === total) {
              await broadcast({ type: "BATCH_PROGRESS", done, total, failed, cancelled: cancelBatch });
            }
          }
        }

        await Promise.all(Array.from({ length: concurrency }, () => worker()));
        const stats = await computeCacheStats();
        await broadcast({ type: "BATCH_DONE", done, total, failed, cancelled: cancelBatch, ...stats });
      })()
    );
  }
});
