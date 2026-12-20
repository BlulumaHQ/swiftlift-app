// Serves static assets.
// - www.<domain> → 301 to the bare domain (one canonical host for SEO).
// - noindex on platform hosts (*.workers.dev etc.) only; custom domains stay indexable.
const PLATFORM_HOST = /(^|\.)(lovable\.app|workers\.dev|pages\.dev|netlify\.app)$/i;

const AUTO_PREVIEW = "https://czdbnlewbbwbtgjjwute.supabase.co/functions/v1/auto-preview";
const PUBLIC_KEY = "sb_publishable_kcpYpK49_gQxhocNbK-dmw_Ixc1dsyb"; // public (publishable) key

async function servePreview(projectId, v) {
  const r = await fetch(AUTO_PREVIEW, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}` },
    body: JSON.stringify({ action: "html", projectId, v }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.html) return new Response("Preview not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(data.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "private, max-age=60",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.replace(/\.$/, "");

    // One address only: https, no www.
    if (host.startsWith("www.") || (host === "swiftlift.app" && url.protocol === "http:")) {
      url.hostname = host.replace(/^www\./, "");
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }

    // Auto-generated homepage concepts: /pv/<projectId>/<A|B> (shown inside the /preview viewer).
    const pv = url.pathname.match(/^\/pv\/([0-9a-f-]{36})\/([AB])\/?$/i);
    if (pv) return servePreview(pv[1], pv[2].toUpperCase());

    const response = await env.ASSETS.fetch(request);
    if (!PLATFORM_HOST.test(host)) return response;
    if (!(response.headers.get("content-type") || "").includes("text/html")) return response;
    const headers = new Headers(response.headers);
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
