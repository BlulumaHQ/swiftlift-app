// Serves static assets.
// - www.<domain> → 301 to the bare domain (one canonical host for SEO).
// - noindex on platform hosts (*.workers.dev etc.) only; custom domains stay indexable.
const PLATFORM_HOST = /(^|\.)(lovable\.app|workers\.dev|pages\.dev|netlify\.app)$/i;

const AUTO_PREVIEW = "https://czdbnlewbbwbtgjjwute.supabase.co/functions/v1/auto-preview";
const PUBLIC_KEY = "sb_publishable_kcpYpK49_gQxhocNbK-dmw_Ixc1dsyb"; // public (publishable) key

const closedPath = (key, v) => (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(key) && key.length === 36 ? `/preview?p=${key}&v=${v}` : `/p/${key}${v === "B" ? "/B" : ""}`);

async function servePreview(projectId, v, k) {
  const r = await fetch(AUTO_PREVIEW, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY, Authorization: `Bearer ${PUBLIC_KEY}` },
    body: JSON.stringify({ action: "html", projectId, v, k }),
  });
  const data = await r.json().catch(() => ({}));
  // Closed: send the visitor to the "preview closed, reopen?" page.
  if (r.ok && data.closed)
    return new Response(null, { status: 302, headers: { Location: closedPath(data.closed, v), "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  if (!r.ok || !data.html) return new Response("Preview not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(data.html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": k ? "no-store" : "private, max-age=60",
      "Referrer-Policy": "same-origin",
    },
  });
}

const JOURNEY = "https://czdbnlewbbwbtgjjwute.supabase.co/functions/v1/client-journey";

// "This is a real customer" page, linked from Sony's 疑似垃圾 email. The button (POST) starts the work,
// so mail scanners that open the link do nothing.
async function holdPage(request, leadId, sig) {
  const page = (body, status = 200) =>
    new Response(
      `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>疑似垃圾 lead</title><body style="font:18px/1.6 system-ui;max-width:480px;margin:15vh auto;padding:0 20px;color:#111">${body}</body></html>`,
      { status, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } },
    );
  if (request.method !== "POST")
    return page(`<h1 style="font-size:24px">確定是真客人？</h1><p>按下後會寄確認信給對方，並開始用 AI 做 preview。</p><form method="post"><button style="font:inherit;font-weight:700;background:#337DAF;color:#fff;border:0;border-radius:10px;padding:14px 22px">是，開始做 preview</button></form>`);
  const r = await fetch(JOURNEY, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: PUBLIC_KEY },
    body: JSON.stringify({ action: "release_lead", leadId, sig }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return page("<p>沒有成功，連結可能不完整。請再按一次信裡的按鈕。</p>", 400);
  return page(out.already ? "<p>這筆之前已經處理過了。</p>" : "<p>好，已寄確認信給對方，preview 開始做了。</p>");
}


/** Basic security headers on every response. Only our own pages may put this site in a frame. */
const SECURITY = {
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy": "frame-ancestors 'self'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

/** App pages without their own HTML file (src/AppRoutes.tsx). Anything else is a real 404. */
const CLIENT_ROUTE = /^\/(deployment|custom-brief|revision-request|addons|support|payment-success|pay-build|revision-payment|start|go-live|review|preview|p|admin\/send|client-upgrades)(\/|$)/;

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

    // Auto-generated homepage concepts: /pv/<projectId or short code>/<A|B> (shown inside the /p/<code> viewer).
    const pv = url.pathname.match(/^\/pv\/([0-9a-z-]{8,60})\/([AB])\/?$/i);
    if (pv) return servePreview(pv[1], pv[2].toUpperCase(), url.searchParams.get("k") || undefined);

    const hold = url.pathname.match(/^\/hold\/([0-9a-f-]{36})\/([0-9a-f]{64})\/?$/i);
    if (hold) return holdPage(request, hold[1], hold[2].toLowerCase());

    let response = await env.ASSETS.fetch(request);
    if (response.status === 404 && (request.method === "GET" || request.method === "HEAD") && !/\.[a-z0-9]+$/i.test(url.pathname)) {
      const shell = await env.ASSETS.fetch(new Request(new URL("/", url), request));
      response = new Response(shell.body, { status: CLIENT_ROUTE.test(url.pathname) ? 200 : 404, headers: shell.headers });
    }
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(SECURITY)) headers.set(k, v);
    // Clients' private preview pages stay out of search, like platform hosts.
    if (PLATFORM_HOST.test(host) || /^\/(p|preview)(\/|$)/i.test(url.pathname)) headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
