// Site check: no AI, no keys. Usage: node check.mjs <baseUrl> [--live] [--out dir]
// red = would block a deploy once blocking is on. yellow = worth fixing, never blocks.
// config.json "ignore": [{ "id": "...", "match": "text", "why": "reason" }] silences an accepted finding.
import { chromium } from "playwright-core";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const args = process.argv.slice(2);
const base = new URL(args[0]).origin;
const live = args.includes("--live");
const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : "site-check-out";
mkdirSync(out, { recursive: true });

const prod = `https://${cfg.domain}`;
const found = new Map(); // id + detail -> finding, with the pages it is on
const done = [];
function add(level, id, title, detail, page = "", example = "") {
  if ((cfg.ignore ?? []).some((i) => i.id === id && `${detail} ${page}`.includes(i.match ?? ""))) return;
  const key = `${id}|${detail}`;
  const f = found.get(key) ?? { level, id, title, detail, ...(example && { example }), pages: [] };
  if (page && !f.pages.includes(page)) f.pages.push(page);
  found.set(key, f);
}
const get = (url, opt = {}) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20000), ...opt, headers: { "user-agent": "BlulumaSiteCheck/1.0", ...(opt.headers ?? {}) } });
async function pool(items, n, fn) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()); }));
}

// ---------- site-wide files ----------
const sm = await get(`${base}/sitemap.xml`).catch(() => null);
const smText = sm?.ok ? await sm.text() : "";
const urls = [...smText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (!urls.length) add("red", "sitemap", "sitemap.xml 打不開或是空的", "/sitemap.xml");
for (const u of urls) if (!u.startsWith(prod)) add("red", "sitemap-host", "sitemap 裡的網址不是正式網域", u);
done.push("sitemap");

const robots = await get(`${base}/robots.txt`).catch(() => null);
const robotsText = robots?.ok ? await robots.text() : "";
if (!robotsText) add("red", "robots", "robots.txt 打不開", "/robots.txt");
else {
  const groups = robotsText.split(/\n\s*\n/);
  const star = groups.find((g) => /user-agent:\s*\*/i.test(g)) ?? "";
  if (/^disallow:\s*\/\s*$/im.test(star)) add("red", "robots-block", "robots.txt 擋住全部搜尋引擎", "Disallow: /");
  if (!/sitemap:/i.test(robotsText)) add("yellow", "robots-sitemap", "robots.txt 沒有寫 sitemap 位置", "/robots.txt");
}
done.push("robots.txt");

const missing = await get(`${base}/site-check-no-such-page-${Date.now()}`).catch(() => null);
if (missing && missing.status !== 404) add("yellow", "soft-404", "不存在的網址沒有回 404", `回應 ${missing.status}，Google 會當成重複頁面`);
done.push("404");

if (live) {
  const h = await get(`http://${cfg.domain}/`).catch(() => null);
  if (!h || ![301, 302, 307, 308].includes(h.status) || !(h.headers.get("location") ?? "").startsWith("https://")) add("red", "https", "http 沒有自動轉到 https", `回應 ${h?.status ?? "連不上"}`);
  const w = await get(`https://www.${cfg.domain}/`).catch(() => null);
  if (!w) add("red", "www", "www 網址打不開", `www.${cfg.domain}`);
  else if (w.status === 200) add("yellow", "www", "www 和沒有 www 各是一個網站，沒有合併", `www.${cfg.domain}`);
  else if (w.status >= 400) add("red", "www", "www 網址打不開", `回應 ${w.status}`);
  const r = await get(`${prod}/`);
  if (/noindex/i.test(r.headers.get("x-robots-tag") ?? "")) add("red", "noindex", "正式網站被設成不讓 Google 收錄", "X-Robots-Tag");
  for (const [k, re] of [["x-content-type-options", /nosniff/i], ["referrer-policy", /./], ["content-security-policy", /frame-ancestors/i]])
    if (!re.test(r.headers.get(k) ?? "")) add("yellow", "headers", "缺少基本安全標頭", k);
  done.push("https", "www", "安全標頭");
}

// ---------- every page ----------
const executablePath = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
const titles = new Map();
const links = new Map(), images = new Map();
const paths = [...new Set(["/", ...urls.map((u) => new URL(u).pathname)])];
// Same template, different data: check up to 6 pages per section in the browser, the rest by status only.
const perSection = new Map();
const deep = paths.filter((p) => {
  const k = p.split("/").slice(0, -1).join("/") || "/";
  const n = (perSection.get(k) ?? 0) + 1; perSection.set(k, n);
  return k === "/" || k === "/zh" || k === "/zh-cn" || n <= 6;
});

await pool(paths, 6, async (p) => {
  const r = await get(base + p).catch(() => null);
  if (!r || r.status !== 200) add("red", "page-status", "頁面直接打開不正常", `${p} 回應 ${r?.status ?? "連不上"}`);
  // The HTML as a crawler gets it, before any script rewrites the tags.
  else {
    const raw = await r.text();
    const bots = raw.match(/<meta[^>]+name=["']robots["'][^>]*>/gi)?.join(" ") ?? "";
    if (/noindex/i.test(bots)) add("red", "noindex", "頁面被設成不讓 Google 收錄", "meta robots", p);
    if (!/<title[^>]*>\s*[^<\s]/i.test(raw)) add("red", "title", "沒有頁面標題", p, p);
    // AI crawlers do not run JavaScript: the heading and text must already be in the raw HTML.
    const body = (raw.split(/<body[^>]*>/i)[1] ?? "").replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ");
    const chars = body.replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, "").length;
    if (!/<h1[\s>]/i.test(body) || chars < 100) add("red", "raw-text", "AI 和搜尋爬蟲讀不到內容（原始 HTML 沒有主標題或正文）", `${chars} 字`, p);
  }
});
done.push("每頁直接打開", "爬蟲讀得到正文");

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36 BlulumaSiteCheck" });
await pool(deep, 3, async (p) => {
  const page = await ctx.newPage();
  const own = (u) => u.startsWith(base) || u.startsWith(prod);
  page.on("pageerror", (e) => add("red", "js-error", "頁面程式出錯", String(e.message).slice(0, 160), p));
  page.on("response", (r) => { if (own(r.url()) && r.status() >= 400) add("red", "broken-file", "網站自己的檔案不見了", `${new URL(r.url()).pathname} 回應 ${r.status()}`, p); });
  try {
    await page.goto(base + p, { waitUntil: "load", timeout: 45000 });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await page.evaluate(async () => {
      document.querySelectorAll("img[loading=lazy]").forEach((i) => (i.loading = "eager"));
      for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
      scrollTo(0, 0);
      await Promise.race([Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 6000))]);
    });
    const d = await page.evaluate(() => {
      const meta = (q) => document.querySelector(q)?.getAttribute("content") ?? "";
      const switcher = /中文|繁體|繁中|简体|簡體|简中|中|繁|简/g;
      return {
        title: document.title, lang: document.documentElement.lang,
        desc: meta('meta[name="description"]'), robots: meta('meta[name="robots"]'), og: meta('meta[property="og:image"]'),
        canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
        icons: [...document.querySelectorAll('link[rel*="icon"]')].map((l) => [l.rel, l.href]),
        h1: document.querySelectorAll("h1").length,
        links: [...document.querySelectorAll("a[href]")].map((a) => a.href),
        dead: [...document.querySelectorAll("a")].filter((a) => ["", "#", "javascript:void(0)"].includes(a.getAttribute("href") ?? "") && !a.getAttribute("role")).map((a) => a.textContent.trim().slice(0, 40) || a.getAttribute("aria-label") || "(沒有文字)"),
        imgs: [...document.images].map((i) => ({ src: i.currentSrc || i.src, ok: i.naturalWidth > 0, alt: i.hasAttribute("alt") })),
        html: document.documentElement.outerHTML, text: document.body.innerText,
        han: [...document.querySelectorAll("main h1,main h2,main h3,main p,main li,main button")].filter((e) => e.offsetParent && !e.closest('[lang^="zh"]')).map((e) => e.innerText.trim()).filter((t) => (t.replace(switcher, "").match(/[\u4e00-\u9fff]/g) ?? []).length >= 4).slice(0, 3),
      };
    });
    if (!d.title) add("red", "title", "沒有頁面標題", p, p);
    else titles.set(d.title, [...(titles.get(d.title) ?? []), p]);
    if (/noindex/i.test(d.robots)) add("red", "noindex", "頁面被設成不讓 Google 收錄", "meta robots", p);
    if (p === "/" && !d.desc) add("red", "description", "首頁沒有 meta description", p, p);
    if (!d.canonical.startsWith(prod)) add("red", "canonical", "canonical 沒有指向正式網域", d.canonical || "沒有 canonical", p);
    else if (new URL(d.canonical).pathname.replace(/\/$/, "") !== p.replace(/\/$/, "")) add("yellow", "canonical-path", "canonical 指到別的頁面", `${p} → ${new URL(d.canonical).pathname}`, p);
    if (d.h1 !== 1) add("yellow", "h1", d.h1 ? "一頁有多個主標題 H1" : "沒有主標題 H1", `${d.h1} 個`, p);
    if (!d.og) add("yellow", "og", "分享到 FB / LINE 沒有預覽圖", p, p); else images.set(d.og, p);
    if (p === "/") {
      if (!d.icons.length) add("red", "favicon", "沒有 favicon", "/");
      if (!d.icons.some(([r]) => r.includes("apple-touch"))) add("yellow", "apple-icon", "沒有 iPhone 主畫面圖示", "apple-touch-icon");
      d.icons.forEach(([, h]) => images.set(h, p));
    }
    for (const l of d.links) if (/^https?:/.test(l)) links.set(l.split("#")[0], p);
    for (const t of d.dead) add("yellow", "dead-link", "按了沒反應的連結", t, p);
    for (const i of d.imgs) {
      if (!i.ok && i.src) add("red", "broken-image", "圖片顯示不出來", i.src.replace(base, "").slice(0, 140), p);
      if (!i.alt) add("yellow", "alt", "圖片沒有 alt 文字", i.src.replace(base, "").slice(0, 140), p);
    }
    for (const [re, t] of [[/google\.com\/url\?/i, "google.com/url 轉址連結"], [/lorem ipsum/i, "Lorem ipsum 假文字"], [/https?:\/\/[^"'\s]*(lovable\.(app|dev)|gpteng)|lovable-uploads/i, "建站工具的連結或檔案"]])
      if (re.test(d.html)) add("red", "leftover", "網站上留有不該出現的東西", t, p);
    if (!/^\/zh/.test(p)) for (const t of d.han) add("yellow", "mixed-lang", "英文頁出現中文", t.slice(0, 60), p);

    // Finish scroll-reveal fades first, or half-faded text reads as low contrast.
    await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important}[data-reveal],[style*='opacity: 0']{opacity:1!important;transform:none!important}" });
    await page.waitForTimeout(400);
    await page.addScriptTag({ path: axePath });
    const ax = await page.evaluate(() => window.axe.run(document, { runOnly: ["color-contrast", "label", "button-name", "link-name"], resultTypes: ["violations"] }));
    const zh = { "color-contrast": "文字顏色太淡，看不清楚", label: "表單欄位沒有名稱", "button-name": "按鈕沒有名稱", "link-name": "連結沒有名稱" };
    for (const v of ax.violations) for (const n of v.nodes.slice(0, 5)) {
      const c = n.any?.[0]?.data;
      const what = n.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 30) || n.html.slice(0, 80);
      // One finding per colour pair: fixing the colour fixes every place it is used.
      if (c?.contrastRatio) add("yellow", v.id, zh[v.id], `文字 ${c.fgColor} 配底色 ${c.bgColor}，對比 ${c.contrastRatio}（要 ${c.expectedContrastRatio}）`, p, what);
      else add("yellow", v.id, zh[v.id], what, p);
    }

    for (const [w, hgt, name] of [[390, 844, "手機"], [768, 1024, "平板"], [1366, 768, "筆電"], [1920, 1080, "桌機"]]) {
      await page.setViewportSize({ width: w, height: hgt });
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        const W = document.documentElement.clientWidth;
        scrollTo({ left: 9999, behavior: "instant" }); const over = Math.round(scrollX); scrollTo({ left: 0, behavior: "instant" });
        const who = over > 1 ? [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > W + 1 && e.getBoundingClientRect().width > 0).map((e) => `${e.tagName.toLowerCase()} "${(e.innerText || e.alt || "").trim().slice(0, 30)}"`).pop() ?? "看不出是哪個元件" : "";
        const logo = [...document.querySelectorAll("header img, header svg")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 40)[0];
        return { over, who, logo: logo ? Math.round(logo.height) : null };
      });
      if (m.over > 1) add("red", "overflow", `${name}版會左右晃動（內容超出螢幕）`, `${w}px 超出 ${m.over}px：${m.who}`, p);
      if (p === "/" && m.logo !== null && m.logo < (w < 768 ? 36 : 48)) add("yellow", "logo-size", `${name}版 logo 太小`, `高 ${m.logo}px`, p);
      if (p === "/" && (w === 390 || w === 1366)) await page.screenshot({ path: join(out, `home-${w}.jpg`), type: "jpeg", quality: 75 });
    }
  } catch (e) { add("red", "page-load", "瀏覽器打不開這一頁", String(e.message).split("\n")[0].slice(0, 160), p); }
  await page.close();
});
done.push("標題", "SEO 標籤", "圖片", "連結", "程式錯誤", "文字對比", "四種螢幕尺寸", "logo 大小", "殘留文字", "中英文混用");
for (const [t, ps] of titles) if (ps.length > 1) add("yellow", "dup-title", "不同頁面用同一個標題", t, ps.join("、"));

// ---------- links and share images ----------
await pool(links, 8, async ([u, p]) => {
  const internal = u.startsWith(base) || u.startsWith(prod);
  const r = await get(internal ? base + new URL(u).pathname : u, { redirect: "follow" }).catch(() => null);
  if (internal && (!r || r.status >= 400)) add("red", "broken-link", "站內連結壞掉", `${new URL(u).pathname} 回應 ${r?.status ?? "連不上"}`, p);
  if (!internal && r && [404, 410].includes(r.status)) add("yellow", "broken-external", "外部連結已失效", `${u} 回應 ${r.status}`, p);
});
await pool(images, 6, async ([u, p]) => {
  const r = await get(u.startsWith(prod) ? base + new URL(u).pathname : u, { redirect: "follow" }).catch(() => null);
  if (!r || !r.ok || !/image|icon/.test(r.headers.get("content-type") ?? "")) add("red", "meta-image", "分享預覽圖或圖示打不開", u.replace(prod, "").replace(base, ""), p);
});
await browser.close();

const items = [...found.values()].sort((a, b) => (a.level === b.level ? b.pages.length - a.pages.length : a.level === "red" ? -1 : 1));
const red = items.filter((i) => i.level === "red").length, yellow = items.length - red;
const result = { domain: cfg.domain, target: live ? "live" : "build", red, yellow, pages: paths.length, pages_deep: deep.length, checks: done, items };
writeFileSync(join(out, live ? "live.json" : "build.json"), JSON.stringify(result, null, 1));
const md = [`## ${live ? "正式網站" : "新版本"}檢查：紅 ${red}、黃 ${yellow}（${paths.length} 頁）`, "", ...items.slice(0, 60).map((i) => `- **${i.level === "red" ? "紅" : "黃"}** ${i.title}：\`${i.detail.replace(/`/g, "'")}\`${i.pages.length ? `（${i.pages.slice(0, 4).join("、")}${i.pages.length > 4 ? ` 等 ${i.pages.length} 頁` : ""}）` : ""}`)].join("\n");
writeFileSync(join(out, live ? "live.md" : "build.md"), md + "\n");
console.log(md);
