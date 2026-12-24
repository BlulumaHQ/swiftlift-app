import { DOMParser, type Element } from "https://deno.land/x/deno_dom@v0.1.45/deno-dom-wasm.ts";

// ---------------- reading the client's current site ----------------
export type Scraped = {
  url: string;
  title: string;
  description: string;
  logo: string | null;
  images: { src: string; alt: string }[];
  nav: string[];
  text: string;
  pages: { url: string; title: string; text: string }[];
  phones: string[];
  emails: string[];
  socials: string[];
  colors: string[];
  lang: string;
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function normUrl(u: string): string {
  u = u.trim();
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}
async function get(url: string, ms = 15000): Promise<{ html: string; url: string } | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    if (!r.ok) return null;
    if (!(r.headers.get("content-type") || "").includes("html")) return null;
    return { html: await r.text(), url: r.url };
  } catch {
    return null;
  }
}
const abs = (src: string, base: string) => {
  try {
    return new URL(src, base).toString();
  } catch {
    return "";
  }
};
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function pageText(doc: ReturnType<DOMParser["parseFromString"]>, cap: number): string {
  if (!doc) return "";
  doc.querySelectorAll("script,style,noscript,svg,iframe").forEach((n) => (n as Element).remove());
  const out: string[] = [];
  doc.querySelectorAll("h1,h2,h3,h4,p,li,td,th,blockquote,address,a.button,button,label,figcaption,dt,dd").forEach((n) => {
    const tag = (n as Element).tagName.toLowerCase();
    const t = clean((n as Element).textContent || "");
    if (!t || t.length < 2) return;
    out.push(/^h[1-4]$/.test(tag) ? `\n## ${t}` : t);
  });
  const seen = new Set<string>();
  return out.filter((t) => (seen.has(t) ? false : (seen.add(t), true))).join("\n").slice(0, cap);
}

function bestSrc(el: Element, base: string): string {
  const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
  if (srcset) {
    const last = srcset.split(/,\s+/).map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).pop();
    if (last) return abs(last, base);
  }
  const s = el.getAttribute("data-src") || el.getAttribute("data-lazy-src") || el.getAttribute("src") || "";
  return s && !s.startsWith("data:") ? abs(s, base) : "";
}

export async function scrape(siteUrl: string): Promise<Scraped> {
  const first = await get(normUrl(siteUrl));
  if (!first) throw new Error(`Couldn't open ${siteUrl}`);
  const base = first.url;
  const host = new URL(base).hostname.replace(/^www\./, "");
  const doc = new DOMParser().parseFromString(first.html, "text/html")!;
  const raw = first.html;

  const title = clean(doc.querySelector("title")?.textContent || "");
  const description = doc.querySelector('meta[name="description"]')?.getAttribute("content") || doc.querySelector('meta[property="og:description"]')?.getAttribute("content") || "";
  const lang = doc.documentElement?.getAttribute("lang") || "en";

  const images: { src: string; alt: string }[] = [];
  const seenImg = new Set<string>();
  const addImg = (src: string, alt = "") => {
    if (!src || seenImg.has(src) || /\.svg(\?|$)/i.test(src) && !/logo/i.test(src)) return;
    if (/(pixel|tracking|facebook\.com\/tr|spacer|blank\.gif|gravatar|badge|icon-?\d*\.png)/i.test(src)) return;
    seenImg.add(src);
    images.push({ src, alt: clean(alt).slice(0, 120) });
  };
  let logo: string | null = null;
  doc.querySelectorAll("img").forEach((n) => {
    const el = n as Element;
    const src = bestSrc(el, base);
    const hint = `${el.getAttribute("alt") || ""} ${el.getAttribute("class") || ""} ${el.getAttribute("id") || ""} ${src}`;
    if (!logo && /logo/i.test(hint)) logo = src;
    addImg(src, el.getAttribute("alt") || "");
  });
  for (const m of raw.matchAll(/url\((['"]?)(https?:\/\/[^'")]+?\.(?:jpe?g|png|webp)(?:\?[^'")]*)?)\1\)/gi)) addImg(m[2]);
  const og = doc.querySelector('meta[property="og:image"]')?.getAttribute("content");
  if (og) addImg(abs(og, base), "og image");
  if (!logo) {
    const headerImg = doc.querySelector("header img, .header img, nav img");
    if (headerImg) logo = bestSrc(headerImg as Element, base);
  }

  const navLinks: { text: string; href: string }[] = [];
  doc.querySelectorAll("header a, nav a").forEach((n) => {
    const el = n as Element;
    const text = clean(el.textContent || "");
    const href = abs(el.getAttribute("href") || "", base);
    if (text && text.length < 40 && href.includes(host) && !navLinks.some((l) => l.text === text)) navLinks.push({ text, href });
  });

  const socials = [...new Set([...raw.matchAll(/https?:\/\/(?:www\.)?(?:facebook|instagram|linkedin|youtube|tiktok|x|twitter|yelp|pinterest)\.com\/[^\s"'<>)]+/gi)].map((m) => m[0]))].filter((s) => !/sharer|share\?|\/tr\?|plugins|dialog/i.test(s)).slice(0, 8);
  const phones = [...new Set([...raw.matchAll(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g)].map((m) => m[0].trim()))].slice(0, 3);
  const emails = [...new Set([...raw.matchAll(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g)].map((m) => m[0]))].filter((e) => !/\.(png|jpe?g|webp|gif)$/i.test(e) && !/sentry|wixpress|example|domain\.com/i.test(e)).slice(0, 3);
  const colorCount = new Map<string, number>();
  for (const m of raw.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const c = m[0].toLowerCase();
    if (/^#(fff|ffffff|000|000000|f{3,6}|e{3,6}|d{3,6}|c{3,6}|333|333333|666|666666|999|999999)$/.test(c)) continue;
    colorCount.set(c, (colorCount.get(c) || 0) + 1);
  }
  const colors = [...colorCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
  const themeColor = doc.querySelector('meta[name="theme-color"]')?.getAttribute("content");
  if (themeColor) colors.unshift(themeColor);

  let text = pageText(doc, 7000);
  if (text.length < 400) {
    // JS-built sites (Wix, Squarespace…): read the rendered text instead.
    try {
      const r = await fetch(`https://r.jina.ai/${base}`, { headers: { Accept: "text/plain" }, signal: AbortSignal.timeout(25000) });
      if (r.ok) {
        const t = await r.text();
        text = t.slice(0, 9000);
        for (const m of t.matchAll(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g)) {
          addImg(m[2], m[1]);
          if (!logo && /logo/i.test(m[1] + m[2])) logo = m[2];
        }
      }
    } catch {
      /* keep what we have */
    }
  }

  // A few inner pages for real content (services, about, menu, prices, contact).
  const wanted = navLinks
    .filter((l) => l.href.replace(/[#?].*$/, "").replace(/\/$/, "") !== base.replace(/[#?].*$/, "").replace(/\/$/, ""))
    .filter((l) => !/#/.test(new URL(l.href).hash || ""))
    .sort((a, b) => Number(/servic|about|menu|price|treat|product|team|contact|work|gallery/i.test(b.text)) - Number(/servic|about|menu|price|treat|product|team|contact|work|gallery/i.test(a.text)))
    .slice(0, 4);
  const pages = (
    await Promise.all(
      wanted.map(async (l) => {
        const r = await get(l.href, 10000);
        if (!r) return null;
        const d = new DOMParser().parseFromString(r.html, "text/html");
        d?.querySelectorAll("img").forEach((n) => {
          const el = n as Element;
          addImg(bestSrc(el, r.url), el.getAttribute("alt") || "");
        });
        return { url: r.url, title: l.text, text: pageText(d, 2500) };
      }),
    )
  ).filter(Boolean) as Scraped["pages"];

  return {
    url: base,
    title,
    description,
    logo,
    images: images.slice(0, 40),
    nav: navLinks.map((l) => l.text).slice(0, 10),
    text,
    pages,
    phones,
    emails,
    socials,
    colors: [...new Set(colors)].slice(0, 6),
    lang,
  };
}

// Only keep images that actually load (and are big enough to matter).
export async function liveImages(list: { src: string; alt: string }[]): Promise<{ src: string; alt: string; ok: boolean }[]> {
  return await Promise.all(
    list.map(async (i) => {
      try {
        const r = await fetch(i.src, { method: "GET", headers: { "User-Agent": UA, Range: "bytes=0-2047" }, signal: AbortSignal.timeout(8000) });
        const ct = r.headers.get("content-type") || "";
        r.body?.cancel();
        return { ...i, ok: (r.ok || r.status === 206) && ct.startsWith("image/") };
      } catch {
        return { ...i, ok: false };
      }
    }),
  );
}

