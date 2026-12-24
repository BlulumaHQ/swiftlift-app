// Auto previews — a lead arrives, homepage concept(s) are generated, checked and emailed with no one waiting.
//   start  → called by client-journey (Meta / SwiftSite form) and send-intake-confirmation (swiftlift.app form).
//            Creates/updates the project, then builds each version in its own invocation (SwiftLift A+B, SwiftSite A).
//   build  → one version: read the client's current site → Claude writes the homepage → QC → save.
//            When every version is ready the previews email goes out through client-journey (one email system).
//            Anything fails QC → no client email; Sony gets a push + email to build it by hand.
//   html   → public: the generated page, served by swiftlift.app/pv/<id or short code>/<v> and swiftsite.ca/pv/…. Closed previews
//            answer { closed: slug } and the site shows the "closed, reopen?" page; Sony's own link (?k=) always opens.
//   status → admin: what happened for a project.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { DOMParser, type Element } from "https://deno.land/x/deno_dom@v0.1.45/deno-dom-wasm.ts";
import { ADMIN_TO, adminHtml, brandOf, sendEmail, type Brand } from "../_shared/emails.ts";
import { ownerLink, previewOpen, SLUG_RE } from "../_shared/previews.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SELF = `${SUPABASE_URL}/functions/v1/auto-preview`;
const JOURNEY = `${SUPABASE_URL}/functions/v1/client-journey`;
const db = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MODEL = "claude-sonnet-5-6";
const MAX_TOKENS = 32000;
// Estimate only (USD per million tokens) — for the AI cost ledger.
const PRICE_IN = 2;
const PRICE_OUT = 10;
const WATCH_SECONDS = 390; // a build still running after this is treated as failed

const VIEW_HOST: Record<Brand, string> = { swiftlift: "https://swiftlift.app", swiftsite: "https://swiftsite.ca" };
const CREDIT: Record<Brand, string> = {
  swiftlift: `Design by <a href="https://swiftlift.app" target="_blank" rel="noopener">SwiftLift.app</a>`,
  swiftsite: `Website by <a href="https://swiftsite.ca" target="_blank" rel="noopener">SwiftSite</a>`,
};

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

async function config(key: string): Promise<string | null> {
  const { data } = await db.from("app_config").select("value").eq("key", key).maybeSingle();
  return data?.value ?? null;
}
async function requireSecret(given: unknown) {
  const expected = await config("ingest_secret");
  if (!expected || given !== expected) throw new HttpError(401, "unauthorized");
}
async function anthropicKey(): Promise<string | null> {
  return Deno.env.get("ANTHROPIC_API_KEY") || (await config("anthropic_api_key"));
}

// ---------------- Sony notifications ----------------
async function push(title: string, message: string, url = "https://swiftlift.app/admin/send") {
  try {
    const [token, user] = await Promise.all([config("pushover_token"), config("pushover_user")]);
    if (!token || !user) return;
    await fetch("https://api.pushover.net/1/messages.json", {
      method: "POST",
      body: new URLSearchParams({ token, user, title: title.slice(0, 250), message: message.slice(0, 1000), url, url_title: "Open" }),
    });
  } catch (e) {
    console.error("[auto-preview] push failed", e);
  }
}
async function tellSony(title: string, rows: Record<string, unknown>, url?: string) {
  await push(title, Object.entries(rows).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n"), url);
  try {
    await sendEmail(ADMIN_TO, title, adminHtml(title, rows, url ? [{ label: "Open", href: url }] : []));
  } catch (e) {
    console.error("[auto-preview] admin email failed", e);
  }
}

// ---------------- reading the client's current site ----------------
type Scraped = {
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

// Wix addresses carry a size ("/v1/fill/w_290,..."). Ask for the owner's file instead, at most 1800px
// (Wix never enlarges it), so photos are sharp and a 4 MB original doesn't slow the page down.
const original = (u: string) =>
  u.replace(/^(https:\/\/static\.wixstatic\.com\/media\/[^/?]+\.(jpe?g|png|webp))(\/v1\/.*)?$/i, "$1/v1/fit/w_1800,h_1800,q_85/photo.$2");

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

async function scrape(siteUrl: string): Promise<Scraped> {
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
    if (!logo && /logo/i.test(hint) && !PARTNER.test(hint)) logo = src;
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

type Pic = { src: string; alt: string; ok: boolean; w: number; h: number };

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
async function liveImages(list: { src: string; alt: string }[]): Promise<Pic[]> {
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

// ---------------- writing the homepage ----------------
const STYLE: Record<string, string> = {
  swiftlift_A: `VERSION A · "Launch Ready" facelift.
Keep the business's own identity (its logo, colours and tone) and make it look current, calm and premium.
Clean editorial layout, generous whitespace, strong typography, clear services overview, about teaser.`,
  swiftlift_B: `VERSION B · "Sales Focused" conversion layout. It must look clearly different from a plain facelift.
Bold hero with one clear primary call to action (call / book / get a quote) and a secondary one,
a trust strip right under the hero (years in business, service area, licences or guarantees — ONLY facts found in the content),
services as benefit-led cards each with its own call to action, a "why choose us" section, a simple 3-step "how it works",
real reviews only if the content contains them, a strong call-to-action band before the footer, and a sticky call button on mobile.`,
  swiftsite_A: `ONE polished redesign that a small business owner would be proud to launch tomorrow.
Keep the business's own identity (logo, colours, tone), make it modern and premium, and make it easy for visitors to call or get in touch.`,
};

function systemPrompt(brand: Brand): string {
  return `You are the lead web designer at ${brand === "swiftsite" ? "SwiftSite" : "SwiftLift"} (20 years of experience). You redesign small-business websites.
You write ONE complete, self-contained HTML document: the HOMEPAGE of a normal multi-page website (not a one-page site).

Hard rules:
- Output only the HTML document, from <!DOCTYPE html> to </html>. No markdown, no explanations.
- All CSS in one <style> tag. You may load Google Fonts. At most a few lines of plain JS (mobile menu, hero slider). No frameworks, no external JS.
- Use ONLY the business's real content given to you: real name, services, prices, hours, phone, email, address, areas served, team names, reviews. Rewrite copy so it reads well, but NEVER invent facts, prices, awards, numbers, testimonials, team members or addresses. If something isn't given, leave it out.
- Images: use ONLY the image URLs listed as available, exactly as written. Never invent image URLs, never use stock or placeholder services.

One idea
- Before writing, find one visual idea that comes from this business's own trade, place or story, and carry it through hero, sections and footer with big type, colour fields and ONE simple shape or line. If it would still make sense with a competitor's name on it, find a better one. Do not explain the idea on the page.

Blurry pictures make the whole site look old
- Every image is listed with its real pixel size. Never show a picture wider than its own pixel width. Under 900px wide is not a hero photo or a full-width photo; under 400px is a small detail at most, or leave it out.
- If no photo is large enough, the hero is typographic: a strong colour field, very large type and the one shape. That is better than a stretched photo.
- Badges and logos of other organizations (insurers, associations, awards, brands): show the image only if it is at least 400px wide, at half its pixel width or less. Otherwise write the accreditation as well-set text. Never redraw anyone's logo.

Logo
- Logo URL given: use that file in the header, untouched, 48–60px tall on desktop and 34–44px on phones (a wide wordmark: 220–280px wide on desktop, 160–200px on phones), flex:none, width and height:auto set so it is never squeezed or cropped. Keep it readable: a dark logo on a light header, a pale logo on a dark one.
- No logo URL: set the business name in one well-chosen typeface. Never draw a symbol, icon or mark for them.

Header
- Desktop: logo, links to the site's real page names (href="#"), one button. The phone number stays on one line (white-space:nowrap).
- Phones: logo on the left, then a round 46px call button with only a phone icon (aria-label with the number), then the menu button. Never the full number in the phone header. The menu works.

Hero (this decides the sale)
- Desktop height clamp(540px,78svh,740px). On phones the headline, one short line and the button fit the first screen.
- Headline: what the customer gets, in 3 to 7 plain words, 72–140px on desktop and 50–72px on phones, line-height under 1.
- With two or more large photos: 3 slides, each with its own photo, headline, line and button, each with a different reveal (clip-path wipe, rise, angled sweep), 7 seconds, 44px controls. Slide 1 is a designed composition: the headline has its own clear area and never covers a face or the subject.
- With fewer: one designed typographic hero with a slow or pointer-driven detail made from the idea.
- The first screen is complete the moment the page loads.

Sections
- 6 to 8 sections, each with a different layout. No row of identical icon cards, no small uppercase label above headings, no card with a coloured stripe on one side, no slanted button corners.
- Services as large rows, a split with a photo, or a big list. Link to inner pages with short links (href="#").
- Awards older than ten years: say it once, calmly, never as the main selling point.

Footer (designed, not four columns on black)
- A full-width closing scene that finishes the idea: one strong line, then the phone number or main action set as large as the width allows, then address, hours, contact and page links, then the credit.

Type and colour
- Two Google Fonts chosen for this trade. Not Inter, Roboto, Poppins, Montserrat, Playfair Display, DM Sans, Barlow or Oswald. Body 17–19px, nothing under 15px.
- About 60/30/10. One signature colour from their logo. No text gradients, no glow, no glass cards, no decorative background stripes.
- Fully responsive (test mentally at 390px, 768px, 1440px). No horizontal scrolling. Text contrast must be readable everywhere.
- One pointer or hover detail made from the idea. Respect prefers-reduced-motion, and keep everything visible if scripts fail.
- No emoji. No "lorem ipsum", no placeholder text, no square-bracket notes, no arch-shaped photo frames, no generic AI gradients-on-everything look.
- Write in the same language as the business's current website.
- The last footer line is the copyright line, ending with: ${CREDIT[brand]}
- Keep it lean: aim for under 16,000 tokens of output.`;
}

function userPrompt(s: Scraped, okImages: Pic[], business: string, style: string): string {
  const pages = s.pages.map((p) => `### Inner page: ${p.title} (${p.url})\n${p.text}`).join("\n\n");
  return `${style}

BUSINESS: ${business || s.title}
CURRENT WEBSITE: ${s.url}
PAGE TITLE: ${s.title}
META DESCRIPTION: ${s.description}
NAVIGATION (real page names): ${s.nav.join(" | ") || "Home, About, Services, Contact"}
LOGO URL: ${s.logo || "none — set the business name as a styled wordmark"}
BRAND COLOURS FOUND ON THE SITE: ${s.colors.join(", ") || "none found — choose a palette that fits the industry"}
PHONE: ${s.phones.join(", ") || "not given"}
EMAIL: ${s.emails.join(", ") || "not given"}
SOCIAL LINKS: ${s.socials.join(" ") || "none"}

AVAILABLE IMAGE URLS (use only these):
${okImages.map((i) => `- ${i.src}  [${i.w ? `${i.w}×${i.h}px` : "size unknown"}${i.w && i.w < 900 ? ", too small for a hero" : ""}]${i.alt ? `  (alt: ${i.alt})` : ""}`).join("\n") || "- none"}

HOMEPAGE CONTENT:
${s.text}

${pages}`;
}

async function claude(system: string, user: string, pictures: { label: string; url: string }[] = [], seconds = WATCH_SECONDS - 30): Promise<{ html: string; inTok: number; outTok: number; stop: string }> {
  const key = await anthropicKey();
  if (!key) throw new Error("No Anthropic API key set (ANTHROPIC_API_KEY)");
  const content = [
    ...pictures.flatMap((p) => [{ type: "text", text: p.label }, { type: "image", source: { type: "url", url: p.url } }]),
    { type: "text", text: user },
  ];
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(seconds * 1000),
  });
  const data = await r.json();
  // A picture the API can't open must not cost the client their preview: go on without pictures.
  if (r.status === 400 && pictures.length && /image|download|url/i.test(JSON.stringify(data))) return await claude(system, user, [], seconds - 15);
  if (!r.ok) throw new Error(`Claude ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  const text = (data.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
  const start = text.search(/<!DOCTYPE html|<html/i);
  const end = text.toLowerCase().lastIndexOf("</html>");
  const html = start >= 0 && end > start ? text.slice(start, end + 7) : text;
  return { html, inTok: data.usage?.input_tokens || 0, outTok: data.usage?.output_tokens || 0, stop: data.stop_reason || "" };
}

// ---------------- new photos when theirs are too small ----------------
// Old sites often only have 300px pictures. When there aren't two photos big enough for a hero, OpenAI makes up to
// three (needs OPENAI_API_KEY; without it, or when anything fails, the page is simply designed without them).
const IMAGE_MODEL = "gpt-image-2.5-flare";
const IMAGE_OUT = 30; // USD per million image output tokens
const PHOTO_RULES = `What a new photo may show: hands or a person at work seen from the side or behind, tools, materials, the kind of
object this business works on, a room or street mood that fits the trade and the city. It illustrates the trade.
Never: their shopfront, building, vehicles with their name, signs, staff presented as their team, a portrait looking at the camera, before/after results,
medical or dental results, dishes or products presented as what they sell, awards, uniforms with a logo, brand badges, readable text, number plates, children.`;

type Made = { src: string; alt: string; w: number; h: number };
type Plan = { business: string; photos: { alt: string; prompt: string }[] };
const jsonIn = (t: string) => JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));

async function ask(content: unknown[], max: number): Promise<{ text: string; cost: number }> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": (await anthropicKey())!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: max, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(45000),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`Claude ${r.status}: ${JSON.stringify(d).slice(0, 200)}`);
  return {
    text: (d.content || []).map((c: { text?: string }) => c.text || "").join(""),
    cost: ((d.usage?.input_tokens || 0) * PRICE_IN + (d.usage?.output_tokens || 0) * PRICE_OUT) / 1e6,
  };
}

const HERO_SIZE = (i: Pic) => i.w >= 1100 && i.h >= 600;

async function planPhotos(s: Scraped, pics: Pic[], v: string): Promise<{ plan: Plan; cost: number }> {
  const big = pics.filter((i) => i.src !== s.logo && HERO_SIZE(i)).length;
  const want = big >= 2 ? 0 : 3 - big;
  const out = await ask([{ type: "text", text: `You are art director for a small-business website redesign (design ${v}). Return only JSON:
{"business":"the business's real name, normal capitals, no slogan or city","photos":[{"alt":"plain description, under 12 words","prompt":""}]}
Give exactly ${want} photos${want ? "; the first is the hero" : " (empty list)"}.

Each prompt describes one realistic landscape photograph in 60 to 110 words: subject, setting, real light, lens, and what stays empty.
- Hero: main subject in the right half, the left 45% calm and uncluttered for a headline. The others: a different subject and distance, no empty side needed.
- All photos share one light and colour mood that suits this brand's colours: ${s.colors.join(", ") || "choose one that fits the trade"}.
- It must look like a working photographer took it: slightly imperfect, natural skin, no studio gloss, no staged smiles, no HDR.
- End each prompt with: "No logos, no signs, no text, no number plates."
${PHOTO_RULES}

SITE TITLE: ${s.title}
DESCRIPTION: ${s.description}
${s.text.slice(0, 3000)}` }], 1500);
  const plan = jsonIn(out.text) as Plan;
  plan.photos = (plan.photos || []).slice(0, want);
  return { plan, cost: out.cost };
}

async function drawPhoto(key: string, prompt: string, path: string): Promise<{ url: string; cost: number }> {
  const r = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: IMAGE_MODEL, prompt, size: "1536x1024", quality: "high", output_format: "jpeg", output_compression: 85 }),
    signal: AbortSignal.timeout(110000),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${d.error?.message || "unknown"}`.slice(0, 300));
  const bytes = Uint8Array.from(atob(d.data[0].b64_json), (c) => c.charCodeAt(0));
  const { error } = await db.storage.from("preview-assets").upload(path, bytes, { contentType: "image/jpeg", upsert: true });
  if (error) throw error;
  return { url: db.storage.from("preview-assets").getPublicUrl(path).data.publicUrl, cost: ((d.usage?.output_tokens || 0) * IMAGE_OUT) / 1e6 };
}

// Looks at the new photos; returns the numbers of the ones that must not be used.
async function badPhotos(made: Made[]): Promise<{ bad: number[]; cost: number }> {
  const out = await ask([
    ...made.flatMap((m, i) => [{ type: "text", text: `PHOTO ${i}` }, { type: "image", source: { type: "url", url: m.src } }]),
    { type: "text", text: `These AI photos are for a real business's website. Reject one if it has readable or garbled text, a logo or brand badge, wrong hands, fingers, limbs or faces, impossible objects or tool use, or anything on this list.\n${PHOTO_RULES}\nReturn only JSON: {"reject":[{"photo":0,"why":""}]}` },
  ], 500);
  return { bad: (jsonIn(out.text).reject || []).map((x: { photo: number }) => Number(x.photo)), cost: out.cost };
}

async function newPhotos(plan: Plan, folder: string, began: number): Promise<{ made: Made[]; cost: number; note: string }> {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!plan.photos.length) return { made: [], cost: 0, note: "their own photos are large enough" };
  if (!key) return { made: [], cost: 0, note: "no OPENAI_API_KEY" };
  let cost = 0;
  let note = "";
  let todo = plan.photos;
  const made: Made[] = [];
  for (let round = 0; round < 2 && todo.length; round++) {
    if (round && Date.now() - began > 110000) break; // leave time to write the page
    const tries = await Promise.allSettled(todo.map((p, i) => drawPhoto(key, p.prompt, `ai/${folder}-${Date.now()}-${i}.jpg`)));
    const fresh: (Made & { from: Plan["photos"][number] })[] = [];
    tries.forEach((t, i) => {
      if (t.status === "fulfilled") {
        cost += t.value.cost;
        fresh.push({ src: t.value.url, alt: todo[i].alt, w: 1536, h: 1024, from: todo[i] });
      } else note = String(t.reason?.message || t.reason).slice(0, 300);
    });
    if (!fresh.length) break;
    const look = await badPhotos(fresh);
    cost += look.cost;
    made.push(...fresh.filter((_, i) => !look.bad.includes(i)).map(({ from: _from, ...m }) => m));
    todo = fresh.filter((_, i) => look.bad.includes(i)).map((f) => f.from);
  }
  return { made, cost, note };
}

// ---------------- quality check ----------------
const ALLOWED_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|swiftlift\.app|swiftsite\.ca)$/i;

async function qc(html: string, s: Scraped, okImages: Pic[], business: string, brand: Brand) {
  const problems: string[] = [];
  const lower = html.toLowerCase();
  if (html.length < 6000) problems.push(`page too short (${html.length} chars)`);
  if (!lower.includes("</html>")) problems.push("page cut off (no </html>)");
  if (!/<header|<nav/i.test(html)) problems.push("no header/navigation");
  if (!/<footer/i.test(html)) problems.push("no footer");
  if (!/<h1/i.test(html)) problems.push("no main heading");
  if (!/name="viewport"/i.test(html)) problems.push("not mobile-ready (no viewport)");
  const bad = lower.match(/lorem ipsum|placeholder|\[your|\[insert|example\.com|xxx-xxx|123-456-7890|todo:|unsplash\.com|picsum|placehold/);
  if (bad) problems.push(`placeholder content: "${bad[0]}"`);
  const name = (business || s.title.split(/[|\-–—]/)[0]).trim().toLowerCase();
  const nameWord = name.split(/\s+/).find((w) => w.length > 3) || name;
  if (nameWord && !lower.includes(nameWord)) problems.push(`business name "${business}" not on the page`);

  const allowed = new Set(okImages.map((i) => i.src));
  if (s.logo) allowed.add(s.logo);
  const used = [
    ...[...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]),
    ...[...html.matchAll(/url\((['"]?)(https?:[^'")]+)\1\)/gi)].map((m) => m[2]),
  ].filter((u) => /^https?:/i.test(u));
  const invented = used.filter((u) => {
    if (allowed.has(u)) return false;
    try {
      return !ALLOWED_HOSTS.test(new URL(u).hostname);
    } catch {
      return true;
    }
  });
  if (invented.length) problems.push(`${invented.length} image(s) not from the client's site: ${invented.slice(0, 2).join(", ")}`);
  if (okImages.filter((i) => i.w >= 900).length >= 2 && !used.length) problems.push("no photos used although the client has photos");
  if (s.logo && !html.includes(s.logo)) problems.push("client logo missing from the page");
  if (!html.includes(brand === "swiftsite" ? "swiftsite.ca" : "swiftlift.app")) problems.push("footer credit missing");
  return { pass: problems.length === 0, problems, images_used: used.length };
}

function finishHtml(html: string): string {
  const head = `<meta name="robots" content="noindex, nofollow"><base target="_top">`;
  return html.replace(/<head([^>]*)>/i, `<head$1>${head}`);
}

// ---------------- actions ----------------
async function actionStart(b: Record<string, any>) {
  await requireSecret(b.secret);
  const brand = brandOf(b.brand);
  const email = String(b.email || "").trim().toLowerCase();
  const website = String(b.website || "").trim();
  if (!website) {
    await tellSony(`Lead without a website — no auto preview: ${email}`, { Email: email, Name: b.name, Brand: brand });
    return { ok: false, reason: "no website" };
  }

  // One project per lead; reuse the one client-journey created (SwiftSite form) when there is one.
  let project: Record<string, any> | null = null;
  if (b.projectId && UUID_RE.test(b.projectId)) project = (await db.from("projects").select("*").eq("id", b.projectId).maybeSingle()).data;
  if (!project && b.leadId && UUID_RE.test(b.leadId)) project = (await db.from("projects").select("*").eq("lead_id", b.leadId).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;
  const patch = {
    client_email: email || project?.client_email,
    client_name: b.name || project?.client_name || null,
    business_name: b.business || project?.business_name || null,
    source_url: website,
    brand,
    status: "new",
    auto_status: "building",
    auto_started_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...(b.leadId && UUID_RE.test(b.leadId) ? { lead_id: b.leadId } : {}),
  };
  if (project) {
    if (project.previews_sent_at || project.auto_status === "building") return { ok: true, skipped: "already in progress", projectId: project.id };
    project = (await db.from("projects").update(patch).eq("id", project.id).select("*").single()).data;
  } else {
    project = (await db.from("projects").insert({ ...patch, source_app: b.source || `${brand}_auto`, project_type: "redesign" }).select("*").single()).data;
  }
  if (!project) throw new Error("could not save project");

  const versions = brand === "swiftsite" ? ["A"] : ["A", "B"];
  await db.from("auto_previews").upsert(versions.map((v) => ({ project_id: project!.id, version: v, status: "queued", html: null, qc: null, error: null })), { onConflict: "project_id,version" });
  for (const v of versions) {
    EdgeRuntime.waitUntil(
      fetch(SELF, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "build", secret: b.secret, projectId: project.id, v }) }).catch((e) => console.error("kick build", e)),
    );
  }
  EdgeRuntime.waitUntil(watchdog(project.id));
  return { ok: true, projectId: project.id, versions };
}

// If a build dies silently (time limit), Sony still hears about it.
async function watchdog(projectId: string) {
  await new Promise((r) => setTimeout(r, WATCH_SECONDS * 1000));
  const { data: rows } = await db.from("auto_previews").select("version,status").eq("project_id", projectId);
  const stuck = (rows || []).filter((r) => r.status === "queued" || r.status === "building");
  if (!stuck.length) return;
  await db.from("auto_previews").update({ status: "failed", error: "timed out", finished_at: new Date().toISOString() }).eq("project_id", projectId).in("status", ["queued", "building"]);
  await finalize(projectId);
}

async function actionBuild(b: Record<string, any>) {
  await requireSecret(b.secret);
  const v = b.v === "B" ? "B" : "A";
  const { data: p } = await db.from("projects").select("*").eq("id", b.projectId).maybeSingle();
  if (!p) throw new HttpError(404, "project not found");
  const brand = brandOf(p.brand);
  const began = Date.now();
  await db.from("auto_previews").update({ status: "building", started_at: new Date().toISOString() }).eq("project_id", p.id).eq("version", v);

  try {
    const s = await scrape(p.source_url);
    const checked = await liveImages(s.images);
    const okImages = checked.filter((i) => i.ok);
    if (s.logo && !checked.find((i) => i.src === s.logo && i.ok)) {
      const [l] = await liveImages([{ src: s.logo, alt: "logo" }]);
      if (!l.ok) s.logo = null;
    }
    if (s.text.length < 200) throw new Error("couldn't read enough content from their current site");
    const style = STYLE[`${brand}_${v}`] || STYLE.swiftlift_A;
    // Extras: the real business name (for the page and the email) and new photos. Never a reason to lose the preview.
    let extra: { made: Made[]; cost: number; note: string } = { made: [], cost: 0, note: "" };
    try {
      const { plan, cost } = await planPhotos(s, okImages, v);
      if (!p.business_name && plan.business) {
        p.business_name = plan.business.slice(0, 80);
        await db.from("projects").update({ business_name: p.business_name }).eq("id", p.id).is("business_name", null);
      }
      extra = await newPhotos(plan, `${p.id}-${v}`, began);
      extra.cost += cost;
    } catch (e) {
      extra.note = String(e instanceof Error ? e.message : e).slice(0, 300);
    }
    if (/OpenAI/.test(extra.note)) await tellSony("⚠️ Preview photos could not be made (the preview itself continues)", { Website: p.source_url, Reason: extra.note });
    okImages.unshift(...extra.made.map((m) => ({ ...m, ok: true })));
    const canSee = (u?: string | null) => !!u && !/\.(svg|avif|ico)(\?|$)/i.test(u);
    const pictures = [
      ...(canSee(s.logo) ? [{ label: "THEIR LOGO:", url: s.logo! }] : []),
      ...okImages.filter((i) => canSee(i.src) && i.src !== s.logo && i.w >= 400).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 8).map((i) => ({ label: `PHOTO ${i.src} (${i.w}×${i.h}px)${extra.made.some((m) => m.src === i.src) ? " NEW, made for this design: use it large, the first one in the hero. Don't caption it as their shop, team or work." : ""}`, url: i.src })),
    ];
    const out = await claude(systemPrompt(brand), userPrompt(s, okImages, p.business_name || "", style), pictures, WATCH_SECONDS - 25 - (Date.now() - began) / 1000);
    const html = finishHtml(out.html);
    const check = await qc(html, s, okImages, p.business_name || "", brand);
    if (out.stop === "max_tokens") check.problems.push("page cut off (hit the length limit)"), (check.pass = false);
    await db
      .from("auto_previews")
      .update({
        status: check.pass ? "ready" : "failed",
        html,
        qc: { ...check, scraped: { images: s.images.length, live_images: okImages.length, logo: s.logo, pages: s.pages.length, text_chars: s.text.length }, photos: { made: extra.made.map((m) => m.src), cost: extra.cost, note: extra.note } },
        error: check.pass ? null : check.problems.join("; "),
        model: MODEL,
        input_tokens: out.inTok,
        output_tokens: out.outTok,
        cost_usd: (out.inTok * PRICE_IN + out.outTok * PRICE_OUT) / 1e6 + extra.cost,
        finished_at: new Date().toISOString(),
      })
      .eq("project_id", p.id)
      .eq("version", v);
  } catch (e) {
    console.error("[auto-preview] build failed", p.id, v, e);
    await db.from("auto_previews").update({ status: "failed", error: String(e instanceof Error ? e.message : e).slice(0, 500), finished_at: new Date().toISOString() }).eq("project_id", p.id).eq("version", v);
  }
  await finalize(p.id);
  return { ok: true };
}

// All versions done → send (all passed) or hand over to Sony (anything failed). Runs once per project.
async function finalize(projectId: string) {
  const { data: rows } = await db.from("auto_previews").select("version,status,error,cost_usd,qc").eq("project_id", projectId);
  if (!rows?.length || rows.some((r) => r.status === "queued" || r.status === "building")) return;
  const allOk = rows.every((r) => r.status === "ready");
  const { data: claimed } = await db.from("projects").update({ auto_status: allOk ? "sending" : "failed" }).eq("id", projectId).eq("auto_status", "building").select("*").maybeSingle();
  if (!claimed) return; // another invocation already finished it
  const p = claimed;
  const brand = brandOf(p.brand);
  const cost = rows.reduce((t, r) => t + Number(r.cost_usd || 0), 0).toFixed(2);
  const viewA = `${VIEW_HOST[brand]}/pv/${p.preview_slug || p.id}/A`;
  const viewB = `${VIEW_HOST[brand]}/pv/${p.preview_slug || p.id}/B`;

  if (!allOk) {
    await tellSony(
      `⚠️ Auto preview failed — please build by hand: ${p.business_name || p.source_url}`,
      {
        Brand: brand,
        Client: p.client_name,
        Email: p.client_email,
        Website: p.source_url,
        Problems: rows.filter((r) => r.status !== "ready").map((r) => `${r.version}: ${r.error}`).join(" | "),
        "Client has": "Only the 'we got your request' email. Nothing else was sent.",
        "AI cost": `~$${cost} USD`,
      },
      "https://swiftlift.app/admin/send",
    );
    return;
  }

  const key = await config("admin_send_key");
  const r = await fetch(JOURNEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "send",
      key,
      template: "previews_ready",
      projectId: p.id,
      brand,
      to: p.client_email,
      name: p.client_name,
      business: p.business_name,
      website: p.source_url,
      linkA: viewA,
      linkB: brand === "swiftsite" ? undefined : viewB,
      pages: "Home",
      auto: true,
      note: rows.some((r) => r.qc?.photos?.made?.length) ? "Some photos in this concept are samples. We'll swap in your own before we go live." : undefined,
    }),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) {
    await db.from("projects").update({ auto_status: "failed" }).eq("id", p.id);
    await tellSony(`⚠️ Previews built but the email failed: ${p.business_name || p.source_url}`, { Error: out.error || r.status, Email: p.client_email, "Version A": viewA, ...(brand === "swiftlift" ? { "Version B": viewB } : {}) });
    return;
  }
  await db.from("projects").update({ auto_status: "sent" }).eq("id", p.id);
  await tellSony(
    `✅ Previews sent automatically: ${p.business_name || p.source_url}`,
    { Brand: brand, Client: p.client_name, Email: p.client_email, Website: p.source_url, "Version A (your own link, never closes)": ownerLink(p, viewA), ...(brand === "swiftlift" ? { "Version B (your own link, never closes)": ownerLink(p, viewB) } : {}), "AI cost": `~$${cost} USD` },
    ownerLink(p, viewA)!,
  );
}

async function actionHtml(b: Record<string, any>) {
  const key = String(b.projectId || "").toLowerCase();
  const col = UUID_RE.test(key) ? "id" : key.length < 60 && SLUG_RE.test(key) ? "preview_slug" : null;
  if (!col) throw new HttpError(404, "not found");
  const { data: p } = await db.from("projects").select("id,brand,status,source_app,paid_at,preview_a_url,preview_expires_at,previews_sent_at,preview_slug,preview_owner_key").eq(col, key).maybeSingle();
  if (!p) throw new HttpError(404, "not found");
  // Test pages that never went to a client (no preview_a_url) have no closing time.
  const owner = !!p.preview_owner_key && b.k === p.preview_owner_key;
  if (p.preview_a_url && !owner && !previewOpen(p)) return { closed: p.preview_slug || p.id };
  const v = b.v === "B" ? "B" : "A";
  const { data } = await db.from("auto_previews").select("html").eq("project_id", p.id).eq("version", v).maybeSingle();
  if (!data?.html) throw new HttpError(404, "not found");
  return { html: data.html };
}

async function actionStatus(b: Record<string, any>) {
  const key = await config("admin_send_key");
  if (!key || b.key !== key) throw new HttpError(401, "unauthorized");
  const { data: rows } = await db.from("auto_previews").select("project_id,version,status,error,qc,cost_usd,started_at,finished_at").eq("project_id", b.projectId);
  return { ok: true, hasKey: !!(await anthropicKey()), rows };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const b = await req.json();
    switch (b.action) {
      case "start":
        return json(await actionStart(b));
      case "build":
        // Answer right away; the build keeps running in the background (Pro plan: up to ~400s).
        await requireSecret(b.secret);
        EdgeRuntime.waitUntil(actionBuild(b).catch((e) => console.error("[auto-preview] build", e)));
        return json({ ok: true, building: true });
      case "html":
        return json(await actionHtml(b));
      case "status":
        return json(await actionStatus(b));
      case "has_key": {
        await requireSecret(b.secret);
        return json({ ok: true, hasKey: !!(await anthropicKey()), hasImageKey: !!Deno.env.get("OPENAI_API_KEY") });
      }
      default:
        return json({ error: "unknown action" }, 400);
    }
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    console.error("[auto-preview]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});
