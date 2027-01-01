// Auto previews — a lead arrives, homepage concept(s) are generated, checked and emailed with no one waiting.
//   start  → called by client-journey (Meta / SwiftSite form) and send-intake-confirmation (swiftlift.app form).
//            Creates/updates the project, then builds each version in its own invocation (SwiftLift A+B, SwiftSite A).
//   build  → one version: read the client's current site → Claude writes the homepage → QC → save.
//            When every version is ready the previews email goes out through client-journey (one email system).
//            Anything fails QC → no client email; Sony gets a push + email to build it by hand.
//   html   → public: the generated page, served by swiftlift.app/pv/<id or short code>/<v> and swiftsite.ca/pv/…. Closed previews
//            answer { closed: slug } and the site shows the "closed, reopen?" page; Sony's own link (?k=) always opens.
//   status → admin: what happened for a project.
import { draw } from "../_shared/directions.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { ADMIN_TO, adminHtml, brandOf, sendEmail, type Brand } from "../_shared/emails.ts";
import { liveImages, scrape, type Pic, type Scraped } from "../_shared/scrape.ts";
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

// ---------------- writing the homepage ----------------
const STYLE: Record<string, string> = {
  swiftlift_A: `VERSION A · "Launch Ready" facelift.
Keep the business's own identity (its logo, colours and tone) and make it look current, calm and premium.
Clean editorial layout, generous whitespace, strong typography, clear services overview, about teaser.`,
  swiftlift_B: `VERSION B · "Sales Focused" conversion layout. It must look clearly different from a plain facelift.
Bold hero with one clear primary call to action (call / book / get a quote) and a secondary one,
a trust strip right under the hero (years in business, service area, licences or guarantees — ONLY facts found in the content),
services told by what the customer gains, reasons to choose them,
real reviews only if the content contains them, a strong call-to-action band before the footer, and a sticky call button on mobile.`,
  swiftsite_A: `ONE polished redesign that a small business owner would be proud to launch tomorrow.
Keep the business's own identity (logo, colours, tone), make it modern and premium, and make it easy for visitors to call or get in touch.`,
};

function systemPrompt(brand: Brand): string {
  return `You are the lead web designer at ${brand === "swiftsite" ? "SwiftSite" : "SwiftLift"} (20 years of experience). You redesign small-business websites.
You write ONE complete, self-contained HTML document: the HOMEPAGE of a normal multi-page website (not a one-page site).

Hard rules:
- Output only the HTML document, from <!DOCTYPE html> to </html>. No markdown, no explanations.
- All CSS in one <style> tag. You may load Google Fonts. A little plain JS (menu, and what your idea needs). No frameworks, no external JS.
- Use ONLY the business's real content given to you: real name, services, prices, hours, phone, email, address, areas served, team names, reviews. Rewrite copy so it reads well, but NEVER invent facts, prices, awards, numbers, testimonials, team members or addresses. If something isn't given, leave it out.
- Photos and names: a section that names a project, address, building, product model or person may hold a client photo ONLY when that photo's own description or file name, or writing you can read in the photo, says it is that very one. Being next to, above, below or in the same row counts as naming it. No proof means that section has type only, and the photo goes in a section that names nothing (a plain gallery of their work with no captions is fine). The owner knows every one of these photos and spots a wrong one at once.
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

Layout: yours to invent
- There is no house layout. With the client data you get a first-screen idea and a few direction cards drawn at random for this job; build on them, bend them, or do something better. Do not fall back on your habit: headline at the left on a wide photo with slides, a row of cards, huge list of services, phone number across the whole footer.
- The first screen decides the sale: one striking composition, complete the moment the page loads. On phones it is its own composition; what they do, where, and a way to act are visible without scrolling. The headline says what the customer gets in plain words and never covers a face or the subject.
- 5 to 8 sections, no two composed alike, no blank holes. No row of identical icon cards, no small uppercase label above headings, no card with a coloured stripe on one side. Link to inner pages with short links (href="#").
- The footer is designed too: it ends the idea and holds address, hours, contact, page links and the credit. How large the phone number is, is a design decision; it is never cut off at 390px, 1280px or 1440px.
- Awards older than ten years: say it once, calmly, never as the main selling point.

Type and colour
- Two Google Fonts chosen for this trade. Not Inter, Roboto, Poppins, Montserrat, Playfair Display, DM Sans, Barlow or Oswald. Body 17–19px, nothing under 15px.
- About 60/30/10. One signature colour from their logo. No text gradients, no glow, no glass cards, no decorative background stripes.
- Fully responsive (test mentally at 390px, 768px, 1440px). No horizontal scrolling. Text contrast must be readable everywhere.
- The desktop header fits on one line at 1200px with even side margins: at most 5 menu links (the rest go in the footer) next to the phone number and one button.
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
FAX: ${s.faxes.join(", ") || "none"} (show it only as "Fax", small, never as a number to call)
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

type Made = { src: string; alt: string; w: number; h: number; hero: boolean };
type Plan = { idea: string; business: string; photos: { alt: string; prompt: string }[] };
// The answers are plain labelled lines, not JSON: one stray quote mark in a photo description used to lose all the photos.
export function readPlan(t: string, want: number): Plan {
  const business = (t.match(/^BUSINESS:[ \t]*(.+)$/m)?.[1] || "").trim();
  const photos = [...t.matchAll(/^ALT:[ \t]*(.+)\s*^PROMPT:[ \t]*([\s\S]*?)(?=^ALT:|^BUSINESS:|$(?![\s\S]))/gm)].map((m) => ({ alt: m[1].trim(), prompt: m[2].trim() })).filter((p) => p.prompt.length > 40);
  if (!business && !photos.length) throw new Error(`photo plan not readable (${t.length} characters)`);
  if (photos.length < want) console.warn("fewer photos planned than asked", photos.length, want);
  return { idea: (t.match(/^IDEA:[ \t]*(.+)$/m)?.[1] || "").trim(), business, photos: photos.slice(0, want) };
}
export function readRejects(t: string, count: number): number[] {
  const line = t.match(/^REJECT:[ \t]*(.*)$/m)?.[1];
  if (line === undefined) return Array.from({ length: count }, (_, i) => i); // no clear answer: don't use the photos
  return [...line.matchAll(/\d+/g)].map((m) => Number(m[0])).filter((n) => n < count);
}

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

async function planPhotos(s: Scraped, pics: Pic[], v: string, cards: string): Promise<{ plan: Plan; cost: number }> {
  const big = pics.filter((i) => i.src !== s.logo && HERO_SIZE(i)).length;
  const want = big >= 2 ? 0 : 3 - big;
  const out = await ask([{ type: "text", text: `You are art director for a small-business website redesign (design ${v}). Answer only with these lines, no other text or formatting:
IDEA: the first screen of the new homepage in 2 or 3 sentences: composition, where the words stand, what is special. Belongs to this trade and business only
BUSINESS: the business's real name, normal capitals, no slogan or city
ALT: plain description of the photo, under 12 words
PROMPT: the photo prompt, on one line
(repeat ALT and PROMPT for each photo)
Give exactly ${want} photos${want ? "; the first is the hero" : ": only the IDEA and BUSINESS lines"}.

Each prompt describes one realistic landscape photograph in 60 to 110 words: subject, setting, real light, lens, and what stays empty.
- Hero: composed for your IDEA; say where the subject stands and which part stays calm if words go there. The others: a different subject and distance.
- The owner knows this trade and spots mistakes at once. Choose subjects that are hard to get wrong: hands with one simple hand tool, a close view of materials or parts lying still, a tidy workbench, a person from behind at work, the finished kind of place or object in good light. Avoid machines in the middle of a cut, joints being assembled, wiring, gauges, engines taken apart and anything where two parts must fit exactly.
- All photos share one light and colour mood that suits this brand's colours: ${s.colors.join(", ") || "choose one that fits the trade"}.
- It must look like a working photographer took it: slightly imperfect, natural skin, no studio gloss, no staged smiles, no HDR.
- End each prompt with: "No logos, no signs, no text, no number plates."
${PHOTO_RULES}

Cards drawn at random for this job, to start your IDEA (bend them, join them or do better):
${cards}

SITE TITLE: ${s.title}
DESCRIPTION: ${s.description}
${s.text.slice(0, 3000)}` }], 6000);
  return { plan: readPlan(out.text, want), cost: out.cost };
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
async function badPhotos(made: Made[]): Promise<{ bad: number[]; cost: number; why: string }> {
  const out = await ask([
    ...made.flatMap((m, i) => [{ type: "text", text: `PHOTO ${i}` }, { type: "image", source: { type: "url", url: m.src } }]),
    { type: "text", text: `These AI photos are for a real business's website. Reject one if it has readable or garbled text, a logo or brand badge, wrong hands, fingers, limbs or faces, impossible objects or tool use, or anything on this list.\n${PHOTO_RULES}\nSay in one short line per photo what you checked, then finish with one line: REJECT: the numbers of the photos to reject, separated by commas, or REJECT: none` },
  ], 4000);
  return { bad: readRejects(out.text, made.length), cost: out.cost, why: out.text.replace(/\s+/g, " ").slice(0, 600) };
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
        fresh.push({ src: t.value.url, alt: todo[i].alt, w: 1536, h: 1024, hero: todo[i] === plan.photos[0], from: todo[i] });
      } else note = `${note} ${String(t.reason?.message || t.reason).slice(0, 300)}`.trim();
    });
    if (!fresh.length) break;
    const look = await badPhotos(fresh);
    cost += look.cost;
    if (look.bad.length) note = `${note} Round ${round + 1}, rejected ${look.bad.join(", ")}: ${look.why}`.trim().slice(0, 1500);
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

// Very large lines (the phone number in the footer, a one-word headline) sometimes come out wider than the screen.
// This shrinks such a line until it fits inside its own column, at every screen size.
const FIT = `<script>(function(){function fit(){var W=document.documentElement.clientWidth;document.querySelectorAll('h1,h1 *,h2,footer a,footer p,footer h2,footer h3,footer div,footer span,footer strong').forEach(function(e){
var own=[].some.call(e.childNodes,function(n){return n.nodeType===3&&n.data.trim()});if(!own)return;if(e.dataset.fit!==undefined){e.style.fontSize=e.dataset.fit;delete e.dataset.fit}var s=parseFloat(getComputedStyle(e).fontSize);if(s<40)return;
var g=document.createRange();g.selectNodeContents(e);var b=g.getBoundingClientRect();if(!b.width)return;var p=e.parentElement,c=getComputedStyle(p),r=p.getBoundingClientRect();
var room=Math.min(W-16,r.right-parseFloat(c.paddingRight||0))-Math.max(b.left,0);if(b.right>W-8&&room>80){e.dataset.fit=e.style.fontSize;e.style.setProperty('font-size',Math.floor(s*Math.min(1,room/b.width)*.985)+'px','important')}})}
fit();addEventListener('load',fit);if(document.fonts)document.fonts.ready.then(fit);var t;addEventListener('resize',function(){clearTimeout(t);t=setTimeout(fit,120)})})()</script>`;
function finishHtml(html: string): string {
  const head = `<meta name="robots" content="noindex, nofollow"><base target="_top">`;
  const end = html.toLowerCase().lastIndexOf("</body>");
  const page = end > 0 ? html.slice(0, end) + FIT + html.slice(end) : html;
  return page.replace(/<head([^>]*)>/i, (_m, a) => `<head${a}>${head}`);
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
  // Orders on the desk list are made by Claude on Sony's subscription, woken by n8n (preview-desk). Everyone else stays on the API engine below.
  const desk = ((await config("desk_emails")) || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  if (desk.includes("*") || desk.includes(email)) { // "*" = every order (Sony 2027-01-01)
    await db.from("auto_previews").update({ status: "building", started_at: new Date().toISOString(), qc: { desk: new Date().toISOString() } }).eq("project_id", project.id);
    const r = await fetch(`${SUPABASE_URL}/functions/v1/preview-desk`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "open", secret: b.secret, projectId: project.id }) });
    await r.body?.cancel();
    return { ok: true, projectId: project.id, versions, desk: true };
  }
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

const newPhotoNote = (m?: Made) =>
  !m ? "" : ` NEW, made for this design: use it large, never captioned as their shop, team or work.${
    m.hero
      ? " This is the hero photo, composed for the first-screen idea: words stand only on its calm part and never run over hands, tools or the subject. On phones give it its own crop, or put the words above or below it."
      : " It has no empty side: put words beside it on a solid colour, not on top of it."}`;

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
    const cards = draw();
    let style = `${STYLE[`${brand}_${v}`] || STYLE.swiftlift_A}\n\nDIRECTION CARDS drawn for this job (a start, not a rule):\n${cards}`;
    // Extras: the real business name (for the page and the email) and new photos. Never a reason to lose the preview.
    let extra: { made: Made[]; cost: number; note: string } = { made: [], cost: 0, note: "" };
    try {
      const { plan, cost } = await planPhotos(s, okImages, v, cards);
      if (plan.idea) style += `\n\nFIRST-SCREEN IDEA (the new photos were made for it): ${plan.idea}`;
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
      ...okImages.filter((i) => canSee(i.src) && i.src !== s.logo && i.w >= 400).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 8).map((i) => ({ label: `PHOTO ${i.src} (${i.w}×${i.h}px)${newPhotoNote(extra.made.find((m) => m.src === i.src))}`, url: i.src })),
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
      note: rows.some((r) => r.qc?.photos?.made?.length || r.qc?.desk) ? "Some photos in this concept are samples. We'll swap in your own before we go live." : undefined,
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
      case "finish": // preview-desk: a version got its verdict
        await requireSecret(b.secret);
        await finalize(String(b.projectId || ""));
        return json({ ok: true });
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
