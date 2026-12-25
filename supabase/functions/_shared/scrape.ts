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
  faxes: string[];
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
// Badges of other organizations are never the business's own logo.
const PARTNER = /\b(icbc|bbb|better business|visa|mastercard|amex|interac|paypal|facebook|instagram|google|yelp|houzz|flag)\b/i;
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

// Wix serves resized copies; the address without "/v1/..." is the file the owner uploaded.
const original = (u: string) => u.replace(/^(https:\/\/static\.wixstatic\.com\/media\/[^/]+)\/v1\/.*$/, "$1");

function bestSrc(el: Element, base: string): string {
  const srcset = el.getAttribute("srcset") || el.getAttribute("data-srcset") || "";
  if (srcset) {
    // Split on ", " only: Wix and Cloudinary addresses have commas inside them.
    const last = srcset.split(/,\s+/).map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).pop();
    if (last) return original(abs(last, base));
  }
  const s = el.getAttribute("data-src") || el.getAttribute("data-lazy-src") || el.getAttribute("src") || "";
  return s && !s.startsWith("data:") ? original(abs(s, base)) : "";
}

// Phone and fax numbers in a page. A number labelled "Fax" is never offered as a phone number.
export function numbersIn(html: string): { phones: string[]; faxes: string[] } {
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/\s+/g, " ");
  const phones = new Map<string, string>();
  const faxes = new Map<string, string>();
  const digits = (n: string) => n.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  for (const m of text.matchAll(/(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]{1,2}\d{3}[\s.-]\d{4}\b/g)) {
    const into = /\b(fax|facsimile|f)\s*(no\.?|number|#)?\s*[:.\-]?\s*$/i.test(text.slice(Math.max(0, m.index! - 24), m.index!)) ? faxes : phones;
    if (!into.has(digits(m[0]))) into.set(digits(m[0]), m[0].trim());
  }
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    const d = digits(m[1]);
    if (d.length === 10 && !phones.has(d)) phones.set(d, `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`);
  }
  for (const d of faxes.keys()) phones.delete(d);
  return { phones: [...phones.values()], faxes: [...faxes.values()] };
}
async function cssPictures(html: string, base: string): Promise<string[]> {
  const css = async (u: string) => {
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
      return r.ok ? (await r.text()).slice(0, 200_000) : "";
    } catch {
      return "";
    }
  };
  const host = new URL(base).hostname.replace(/^www\./, "");
  const own = (u: string) => /^https?:/.test(u) && new URL(u).hostname.replace(/^www\./, "") === host;
  const imports = (t: string, at: string) => [...t.matchAll(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)/gi)].map((m) => abs(m[1], at)).filter(own);
  const linked = [...html.matchAll(/<link\b[^>]*>/gi)].filter((m) => /stylesheet/i.test(m[0])).map((m) => abs(m[0].match(/href=["']?([^"'\s>]+)/i)?.[1] || "", base)).filter(own);
  const first = [...new Set([...linked, ...imports(html, base)])].slice(0, 5);
  const sheets = await Promise.all(first.map(async (u) => ({ u, t: await css(u) })));
  const second = [...new Set(sheets.flatMap((x) => imports(x.t, x.u)))].filter((u) => !first.includes(u)).slice(0, 4);
  sheets.push(...(await Promise.all(second.map(async (u) => ({ u, t: await css(u) })))));
  const found = [{ u: base, t: html }, ...sheets].flatMap((x) => [...x.t.matchAll(/url\(\s*["']?([^"')]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"')]*)?)["']?\s*\)/gi)].map((m) => abs(m[1], x.u))).filter(own);
  const rank = (u: string) => (/logo/i.test(u) ? 0 : /header|banner|masthead|title/i.test(u) ? 1 : 2);
  return [...new Set(found)].filter((u) => !/(bullet|arrow|button|btn|sprite|shadow|corner|gradient|icon|pattern|tile|spacer)/i.test(u)).sort((x, y) => rank(x) - rank(y)).slice(0, 6);
}
const emailsIn = (html: string) => [...html.matchAll(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g)].map((m) => m[0].replace(/\.$/, "")).filter((e) => !/\.(png|jpe?g|webp|gif)$/i.test(e) && !/sentry|wixpress|example|domain\.com/i.test(e));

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
    if (!logo && /logo|trade-?mark/i.test(hint) && !PARTNER.test(hint)) logo = src;
    addImg(src, el.getAttribute("alt") || "");
  });
  // The picture in the page header is the business's own logo, whatever the file is called.
  for (const n of doc.querySelectorAll("header img, #SITE_HEADER img, .header img")) {
    const el = n as Element;
    const src = bestSrc(el, base);
    if (src && !PARTNER.test(`${el.getAttribute("alt") || ""} ${src}`)) {
      logo = src;
      break;
    }
  }
  for (const m of raw.matchAll(/url\((['"]?)(https?:\/\/[^'")]+?\.(?:jpe?g|png|webp)(?:\?[^'")]*)?)\1\)/gi)) addImg(m[2]);
  const og = doc.querySelector('meta[property="og:image"]')?.getAttribute("content");
  if (og) addImg(abs(og, base), "og image");
  if (!logo) {
    const headerImg = doc.querySelector("header img, .header img, nav img");
    if (headerImg) logo = bestSrc(headerImg as Element, base);
  }

  // Old sites often draw the logo and header pictures as CSS backgrounds.
  for (const u of await cssPictures(raw, base)) {
    if (!logo && /logo/i.test(u) && !PARTNER.test(u)) logo = u;
    addImg(u, /logo|header|banner|masthead|title/i.test(u) ? "header picture from the stylesheet, may be the logo" : "background from the stylesheet");
  }

  const navLinks: { text: string; href: string }[] = [];
  const big = new Set<string>(); // pages linked from a headline: on old sites that is the page that matters most
  const addNav = (n: unknown, max = 40) => {
    const el = n as Element;
    const text = clean(el.textContent || "");
    const href = abs(el.getAttribute("href") || "", base);
    if (!/^https?:/i.test(href) || new URL(href).hostname.replace(/^www\./, "") !== host || /\.(jpe?g|png|gif|webp|pdf)$/i.test(href)) return;
    if (max > 40) big.add(href);
    if (text && text.length < max && !navLinks.some((l) => l.text === text)) navLinks.push({ text, href });
  };
  doc.querySelectorAll("h1 a, h2 a").forEach((n) => addNav(n, 120));
  doc.querySelectorAll("header a, nav a").forEach((n) => addNav(n));
  // Old sites have no <header> or <nav>: their menu is just links on the page.
  if (navLinks.length < 2 + big.size) doc.querySelectorAll("a").forEach((n) => addNav(n));

  const socials = [...new Set([...raw.matchAll(/https?:\/\/(?:www\.)?(?:facebook|instagram|linkedin|youtube|tiktok|x|twitter|yelp|pinterest)\.com\/[^\s"'<>)]+/gi)].map((m) => m[0]))].filter((s) => !/sharer|share\?|\/tr\?|plugins|dialog/i.test(s)).slice(0, 8);
  let allHtml = raw; // plus the inner pages below: phone and email are often only on the contact page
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
  const rank = (t: string) => (/contact|visit|location|directions|our shop|\blocal\b/i.test(t) ? 3 : /servic|about|menu|price|treat|product|team/i.test(t) ? 2 : /work|gallery|project|portfolio|before/i.test(t) ? 1 : 0);
  const wanted = navLinks
    .filter((l) => l.href.replace(/[#?].*$/, "").replace(/\/$/, "") !== base.replace(/[#?].*$/, "").replace(/\/$/, ""))
    .filter((l) => !/#/.test(new URL(l.href).hash || ""))
    .sort((a, b) => (big.has(b.href) ? 4 : rank(b.text)) - (big.has(a.href) ? 4 : rank(a.text)))
    .slice(0, 6);
  const pages = (
    await Promise.all(
      wanted.map(async (l) => {
        const r = await get(l.href, 10000);
        if (!r) return null;
        allHtml += `\n${r.html}`;
        const d = new DOMParser().parseFromString(r.html, "text/html");
        d?.querySelectorAll("img").forEach((n) => {
          const el = n as Element;
          addImg(bestSrc(el, r.url), el.getAttribute("alt") || "");
        });
        return { url: r.url, title: l.text, text: pageText(d, 2500) };
      }),
    )
  ).filter(Boolean) as Scraped["pages"];

  const { phones, faxes } = numbersIn(allHtml);
  const emails = [...new Set(emailsIn(allHtml.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, " ")))].slice(0, 3);

  return {
    url: base,
    title,
    description,
    logo,
    images: images.slice(0, 40),
    nav: navLinks.map((l) => l.text).filter((x) => x.length < 40).slice(0, 10),
    text,
    pages,
    phones: phones.slice(0, 3),
    faxes: faxes.slice(0, 2),
    emails,
    socials,
    colors: [...new Set(colors)].slice(0, 6),
    lang,
  };
}

export type Pic = { src: string; alt: string; ok: boolean; w: number; h: number };

// Width and height from the first bytes of a PNG, GIF, WebP or JPEG (0 when unknown).
export function pixelSize(b: Uint8Array): [number, number] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 30) {
    if (tag(1, 3) === "PNG") return [v.getUint32(16), v.getUint32(20)];
    if (tag(0, 3) === "GIF") return [v.getUint16(6, true), v.getUint16(8, true)];
    if (tag(0, 4) === "RIFF" && tag(8, 4) === "WEBP") {
      if (tag(12, 4) === "VP8X") return [1 + (b[24] | (b[25] << 8) | (b[26] << 16)), 1 + (b[27] | (b[28] << 8) | (b[29] << 16))];
      if (tag(12, 4) === "VP8L") return [1 + (((b[22] & 0x3f) << 8) | b[21]), 1 + (((b[24] & 0xf) << 10) | (b[23] << 2) | (b[22] >> 6))];
      return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff];
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i + 9 < b.length && b[i] === 0xff; i += 2 + v.getUint16(i + 2)) {
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [v.getUint16(i + 7), v.getUint16(i + 5)];
      }
    }
  }
  return [0, 0];
}

// Keep images that load, with their real size, so a small old picture is never stretched.
export async function liveImages(list: { src: string; alt: string }[]): Promise<Pic[]> {
  return await Promise.all(
    list.map(async (i) => {
      const dead = { ...i, ok: false, w: 0, h: 0 };
      try {
        const r = await fetch(i.src, { headers: { "User-Agent": UA, Range: "bytes=0-65535" }, signal: AbortSignal.timeout(8000) });
        if (!(r.ok || r.status === 206) || !(r.headers.get("content-type") || "").startsWith("image/")) return r.body?.cancel(), dead;
        const reader = r.body!.getReader();
        let head = new Uint8Array(0);
        while (head.length < 65536) {
          const { done, value } = await reader.read();
          if (done) break;
          const joined = new Uint8Array(head.length + value.length);
          joined.set(head);
          joined.set(value, head.length);
          head = joined;
        }
        reader.cancel().catch(() => {});
        const [w, h] = pixelSize(head);
        return { ...i, ok: !(w && w < 60), w, h };
      } catch {
        return dead;
      }
    }),
  );
}
