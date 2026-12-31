/**
 * Cloudflare Pages Function — Safe CORS Proxy for official Sabbath School & Fustero PowerPoint APIs.
 * Route: /api/proxy?url=https%3A%2F%2Fsabbath-school.adventech.io%2F...
 */

const ALLOWED_HOST_SUFFIXES = [
  "adventech.io",
  "sabbath-school-media-tmp.s3.amazonaws.com",
  "fustero.es",
];

function isAllowedUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase();
  const ok = ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith("." + suffix));
  return ok ? parsed : null;
}

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Range, Content-Type",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Content-Type, Accept-Ranges",
    ...extra,
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function onRequest(context) {
  const { request } = context;
  if (request.method === "OPTIONS") {
    return onRequestOptions();
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }

  const reqUrl = new URL(request.url);
  const targetRaw = reqUrl.searchParams.get("url");
  if (!targetRaw) {
    return new Response(JSON.stringify({ error: "Missing url query parameter" }), {
      status: 400,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }

  const target = isAllowedUrl(targetRaw);
  if (!target) {
    return new Response(JSON.stringify({ error: "Upstream host not allowed" }), {
      status: 403,
      headers: corsHeaders({ "Content-Type": "application/json" }),
    });
  }

  const upstreamHeaders = new Headers();
  const accept = request.headers.get("Accept");
  if (accept) upstreamHeaders.set("Accept", accept);
  const range = request.headers.get("Range");
  if (range) upstreamHeaders.set("Range", range);
  upstreamHeaders.set("User-Agent", "NyimboZaKristoPWA/1.0.20 (+https://nyimbo-za-kristo.pages.dev)");

  try {
    const upstreamRes = await fetch(target.toString(), {
      method: request.method,
      headers: upstreamHeaders,
      redirect: "follow",
      cf: {
        cacheTtl: target.pathname.match(/\.(pdf|png|jpe?g|webp|pptx|mp3|m4a)$/i) ? 86400 : 1800,
        cacheEverything: true,
      },
    });

    const contentType = upstreamRes.headers.get("Content-Type") || "application/octet-stream";
    const isMedia = /\.(pdf|png|jpe?g|webp|pptx|ppsx|docx|mp3|m4a)$/i.test(target.pathname) ||
      contentType.startsWith("image/") ||
      contentType.includes("pdf") ||
      contentType.startsWith("audio/");

    const outHeaders = corsHeaders({
      "Content-Type": contentType,
      "Cache-Control": isMedia ? "public, max-age=86400" : "public, max-age=1800",
    });

    for (const h of ["Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
      const val = upstreamRes.headers.get(h);
      if (val) outHeaders[h] = val;
    }

    return new Response(request.method === "HEAD" ? null : upstreamRes.body, {
      status: upstreamRes.status,
      headers: outHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Upstream fetch failed", detail: String(err && err.message || err) }),
      {
        status: 502,
        headers: corsHeaders({ "Content-Type": "application/json" }),
      }
    );
  }
}
