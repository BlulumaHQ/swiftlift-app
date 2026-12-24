// Preview engine v2, lab copy. Builds homepage concepts the way the live flow will, but never emails anyone.
//   run {secret, website, business} → project (status previews_expired, source_app "lab") → brief → build A+B → look → fix
//   Every stage runs in its own invocation, so none hits the time limit. Viewed at swiftlift.app/pv/<projectId>/<A|B>.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { liveImages, scrape } from "../_shared/scrape.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const BASE = Deno.env.get("SUPABASE_URL")!;
const SELF = `${BASE}/functions/v1/preview-lab`;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DESIGN = "claude-opus-5-6"; // idea + page
const JUDGE = "claude-sonnet-5-6"; // looks at the screenshots
const PASS = 8;
const MAX_FIX = 2;

const cfg = async (k: string) => (await db.from("app_config").select("value").eq("key", k).maybeSingle()).data?.value ?? null;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

type Block = { type: "text"; text: string } | { type: "image"; source: Record<string, string> };
type Used = { model: string; inTok: number; outTok: number };
const txt = (text: string): Block => ({ type: "text", text });
const imgUrl = (url: string): Block => ({ type: "image", source: { type: "url", url } });

// A full page is too tall for the model to read, so cut it into screens.
let magick: Promise<void> | null = null;
async function tiles(label: string, d: string, step: number, max: number): Promise<Block[]> {
  magick ??= Deno.readFile(new URL("magick.wasm", import.meta.resolve("npm:@imagemagick/magick-wasm@0.0.30"))).then((b) => initializeImageMagick(b));
  await magick;
  const bytes = Uint8Array.from(atob(d.split(",")[1]), (c) => c.charCodeAt(0));
  const out: Block[] = [];
  ImageMagick.read(bytes, (img) => {
    const n = Math.min(max, Math.ceil(img.height / step));
    for (let i = 0; i < n; i++) {
      const h = Math.min(step, img.height - i * step);
      if (h < 80) break;
      img.clone((c) => {
        c.crop(new MagickGeometry(0, i * step, img.width, h));
        c.resetPage();
        c.quality = 78;
        c.write(MagickFormat.Jpeg, (o) => {
          let t = "";
          for (let k = 0; k < o.length; k += 32768) t += String.fromCharCode(...o.subarray(k, k + 32768));
          out.push(txt(`${label}, screen ${i + 1} from the top`), { type: "image", source: { type: "base64", media_type: "image/jpeg", data: btoa(t) } });
        });
      });
    }
  });
  return out;
}

async function claude(model: string, effort: string, system: string, content: Block[], max: number, seconds = 350) {
  const until = Date.now() + seconds * 1000;
  const key = Deno.env.get("ANTHROPIC_API_KEY") || (await cfg("anthropic_api_key"));
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: max, stream: true, output_config: { effort }, system, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(375000),
  });
  if (!r.ok) throw new Error(`${model} ${r.status}: ${(await r.text()).slice(0, 400)}`);
  let text = "", inTok = 0, outTok = 0, stop = "", buf = "";
  for await (const part of r.body!.pipeThrough(new TextDecoderStream())) {
    buf += part;
    const lines = buf.split("\n");
    buf = lines.pop()!;
    for (const l of lines) {
      if (!l.startsWith("data: ")) continue;
      const e = JSON.parse(l.slice(6));
      if (e.type === "message_start") inTok = e.message.usage.input_tokens;
      if (e.type === "content_block_delta" && e.delta.type === "text_delta") text += e.delta.text;
      if (e.type === "message_delta") { outTok = e.usage.output_tokens; stop = e.delta.stop_reason; }
      if (e.type === "error") throw new Error(JSON.stringify(e.error));
    }
    if (Date.now() > until) { stop = "time"; outTok ||= Math.round(text.length / 3); break; }
  }
  return { text, inTok, outTok, stop, model };
}
const asJson = (t: string) => JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));

// Pictures of a page, cut into screens, made by preview-shot (own function: image work uses up the CPU limit).
async function screens(label: string, url: string, strategy: "desktop" | "mobile", max: number): Promise<Block[]> {
  const secret = await cfg("ingest_secret");
  for (let i = 0; i < 2; i++) {
    const r = await fetch(`${BASE}/functions/v1/preview-shot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret, url, strategy, max }), signal: AbortSignal.timeout(120000) }).catch(() => null);
    const d = r?.ok ? await r.json() : null;
    if (d?.urls?.length) return d.urls.flatMap((u: string, k: number) => [txt(`${label}, screen ${k + 1} from the top`), imgUrl(u)]);
  }
  return [];
}

async function claude(model: string, effort: string, system: string, content: Block[], max: number, seconds = 350) {
  const until = Date.now() + seconds * 1000;
  const key = Deno.env.get("ANTHROPIC_API_KEY") || (await cfg("anthropic_api_key"));
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: max, stream: true, output_config: { effort }, system, messages: [{ role: "user", content }] }),
    signal: AbortSignal.timeout(375000),
  });
  if (!r.ok) throw new Error(`${model} ${r.status}: ${(await r.text()).slice(0, 400)}`);
  let text = "", inTok = 0, outTok = 0, stop = "", buf = "";
  for await (const part of r.body!.pipeThrough(new TextDecoderStream())) {
    buf += part;
    const lines = buf.split("\n");
    buf = lines.pop()!;
    for (const l of lines) {
      if (!l.startsWith("data: ")) continue;
      const e = JSON.parse(l.slice(6));
      if (e.type === "message_start") inTok = e.message.usage.input_tokens;
      if (e.type === "content_block_delta" && e.delta.type === "text_delta") text += e.delta.text;
      if (e.type === "message_delta") { outTok = e.usage.output_tokens; stop = e.delta.stop_reason; }
      if (e.type === "error") throw new Error(JSON.stringify(e.error));
    }
    if (Date.now() > until) { stop = "time"; outTok ||= Math.round(text.length / 3); break; }
  }
  return { text, inTok, outTok, stop, model };
}
const asJson = (t: string) => JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));

// Full-page picture of any public page, taken by Google PageSpeed (free, key already in app_config).
async function shot(url: string, strategy: "desktop" | "mobile"): Promise<string | null> {
  const key = await cfg("pagespeed_api_key");
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?category=performance&strategy=${strategy}&key=${key}&url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(80000) });
      const d = (await r.json())?.lighthouseResult?.fullPageScreenshot?.screenshot?.data;
      if (d) return d;
    } catch (e) {
      console.error("[lab] shot", strategy, e);
    }
  }
  return null;
}

const CRAFT = `CRAFT RULES (a page that breaks one is rejected)
Brand
- What must survive from the client: the logo exactly as it is, one signature colour taken from the logo, and the personality of the business. Everything else may and should change: proportions of colour, supporting colours, typefaces, scale, layout, motion. The old website is reference, not the brand.
- One idea per page, taken from this client's own story, trade, place or name, and carried through hero, sections, details and footer. If the idea would still make sense with a competitor's logo on it, it is the wrong idea.
- The logo must be plainly readable. A logo with white or pale lettering goes on a dark header, a dark logo on a light header. No filters or boxes to rescue it.
Hero
- Desktop height clamp(540px,80svh,750px); on phones the headline, one line of copy and the button fit the first screen.
- A slider when the client has two or more good photos: slide 1 is a designed composition that states the idea; the later slides are full-width photos, each with its own headline, line and button. Every slide has its own reveal. 7 seconds each, 44px controls, all slides reachable without waiting.
- A device used on slide 1 is not repeated on the photo slides, and not copied again by the section below.
- Text never covers a face. Give text a real gradient behind it, not a grey veil over the whole photo.
Page
- Homepage of a multi-page site: 6 to 8 sections, each a different layout. Never three equal icon cards. Photos large. Sections have designed backgrounds: colour fields to the edges, a pattern or a giant crop of a shape from the brand.
- Type: two families from Google Fonts chosen for this trade. Never Fraunces, Playfair Display, Inter, Poppins, Montserrat, Roboto or DM Sans. Headline 44 to 110px on desktop, body 17 to 19px, nothing under 15px. No tracked uppercase labels above headings, no numbered eyebrows, no italic accent word.
- Colour about 60/30/10. No gradients on text, no purple or blue glow, no glass cards, no cream with terracotta unless the logo is.
- Decoration never follows the visitor down the page or competes with the content. Movement lives in the hero, on hover and in one gentle reveal. Respect prefers-reduced-motion.
- Footer is designed: a full-width closing scene that finishes the idea, with one strong line or a giant crop of a brand shape, then contact, links and credit. Never plain columns. Do not retype the logo in another font as a big wordmark.
- Header logo 56 to 64px tall on desktop, 44 to 50px on phones, flex:none.
Facts
- Only facts given. Never invent numbers, awards, reviews, names, dates or promises. If there are no reviews, there is no review section.
- Headlines say what the customer gets, in plain confident words. No "elevate", "unlock", "seamless", "world-class", and no "not X, but Y".
Code
- One self-contained HTML file, CSS in one style tag, a few lines of plain JS. Google Fonts allowed. Only the image URLs listed. Links are href="#" with preventDefault, never dead jumps.
- Content is visible without scroll events: reveals start visible if JS fails, and nothing important waits at opacity 0.
- No horizontal overflow at 360px. Mobile menu works. Buttons 44px or taller. No loading="lazy". A headline never touches the text under it. No emoji, no lorem ipsum, no square-bracket notes.`;

// deno-lint-ignore no-explicit-any
type Any = any;
async function load(id: string) {
  const { data: p } = await db.from("projects").select("*").eq("id", id).single();
  const { data: rows } = await db.from("auto_previews").select("*").eq("project_id", id);
  return { p: p as Any, row: (v: string) => rows!.find((r: Any) => r.version === v) as Any };
}
async function save(id: string, v: string, patch: Record<string, Any>, used?: Used) {
  const { data } = await db.from("auto_previews").select("input_tokens,output_tokens,qc").eq("project_id", id).eq("version", v).single();
  const r = data as Any;
  const usage = [...(r.qc?.usage || []), ...(used ? [[used.model, used.inTok, used.outTok]] : [])];
  const cost = usage.reduce((t: number, [m, i, o]: Any) => t + (m === DESIGN ? i * 4 + o * 20 : i * 2 + o * 10) / 1e6, 0);
  await db.from("auto_previews").update({
    ...patch,
    qc: { ...r.qc, ...(patch.qc || {}), usage },
    cost_usd: cost,
    input_tokens: (r.input_tokens || 0) + (used?.inTok || 0),
    output_tokens: (r.output_tokens || 0) + (used?.outTok || 0),
  }).eq("project_id", id).eq("version", v);
}
async function next(body: Record<string, unknown>) {
  await fetch(SELF, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, secret: await cfg("ingest_secret") }) });
}
const usable = (u?: string | null) => !!u && !/\.(svg|avif|ico)(\?|$)/i.test(u);

// 1. Study the business and find two ideas that could belong to nobody else.
async function brief(id: string) {
  const { p } = await load(id);
  const s = await scrape(p.source_url);
  const images = (await liveImages(s.images)).filter((i) => i.ok).map(({ src, alt }) => ({ src, alt }));
  const old = await screens("THEIR WEBSITE TODAY", p.source_url, "desktop", 4);
  const content: Block[] = [...old];
  images.filter((i) => usable(i.src)).slice(0, 14).forEach((i) => content.push(txt(`IMAGE ${i.src} (alt: ${i.alt || "none"})`), imgUrl(i.src)));
  content.push(txt(`BUSINESS: ${p.business_name}
SITE: ${s.url}
TITLE: ${s.title}
DESCRIPTION: ${s.description}
MENU: ${s.nav.join(" | ")}
OTHER IMAGE URLS: ${images.filter((i) => !usable(i.src)).map((i) => i.src).join(" ")}
LOGO GUESS (may be wrong, check the pictures): ${s.logo}
COLOURS IN CODE: ${s.colors.join(", ")}

${s.text}

${s.pages.map((x) => `## ${x.title}\n${x.text}`).join("\n\n")}

You are the creative director. Study the pictures before deciding anything. Return only JSON:
{"logo":{"url":"the business's own main logo from the list, or null if none is usable. Never a partner, sub-brand or client logo","lettering":"light|dark|mixed","header":"header background colour it is readable on","colour":"signature hex from the logo"},
"brand":{"personality":"3 plain adjectives","story":"the most specific true thing about them","old_look":"one sentence"},
"photos":[{"url":"","shows":"","focus":"where the face or subject sits, e.g. right third","quality":"hero|section|skip"}],
"A":CONCEPT,"B":CONCEPT}
CONCEPT = {"name":"","idea":"one sentence: the visual idea and where in their story it comes from","feel":"","colour":"hex values with roles and rough share of the page","fonts":["display","text"],"hero":"slide by slide, with exact headline, line, button","sections":["6 to 8 entries: layout, content, exact heading"],"details":"2 or 3 crafted details made from the idea","footer":"the closing scene"}

A is the calm, premium one. B sells: it asks what the visitor needs right under the hero, gives every service its own button, and ends in a short form. They must look like two different designers worked for the same client: different idea, typefaces, colour proportions, slide-1 composition, first photo, section layouts, headings and footer. One is mostly light, the other mostly dark or in a strong colour.
Before answering, test each concept: put a competitor's logo on it. If it still works, replace the idea.

${CRAFT}`));
  const out = await claude(DESIGN, "medium", "You are an award-winning brand and web designer who hates templates.", content, 20000);
  const base = { plan: asJson(out.text), site: { ...s, images }, old };
  await save(id, "A", { qc: base }, out);
  await save(id, "B", { qc: base });
  await Promise.all(["A", "B"].map((v) => next({ action: "build", id, v })));
}

// 2. Write one page from its concept.
async function build(id: string, v: string) {
  const { p, row } = await load(id);
  const { plan, site } = row(v).qc;
  const other = plan[v === "A" ? "B" : "A"];
  const pics = (plan.photos || []).filter((x: Any) => x.quality !== "skip" && usable(x.url) && site.images.some((i: Any) => i.src === x.url)).slice(0, 8);
  const content: Block[] = [];
  if (usable(plan.logo?.url)) content.push(txt("THE LOGO:"), imgUrl(plan.logo.url));
  pics.forEach((x: Any) => content.push(txt(`PHOTO ${x.url} | ${x.shows} | subject: ${x.focus}`), imgUrl(x.url)));
  content.push(txt(`Write the homepage for ${p.business_name}. Output only the HTML document.

YOUR CONCEPT
${JSON.stringify(plan[v], null, 1)}

LOGO: ${JSON.stringify(plan.logo)}
BRAND: ${JSON.stringify(plan.brand)}

A SECOND DESIGNER IS DOING THIS, so stay away from it: ${other.idea} Fonts: ${other.fonts.join(" + ")}. Hero: ${JSON.stringify(other.hero)}

IMAGE URLS YOU MAY USE (nothing else):
${site.images.map((i: Any) => i.src).join("\n")}
MENU: ${site.nav.join(" | ")}
PHONE: ${site.phones.join(", ") || "not given"}  EMAIL: ${site.emails.join(", ") || "not given"}  SOCIAL: ${site.socials.join(" ") || "none"}
LANGUAGE: same as their site.

THEIR CONTENT
${site.text}
${site.pages.map((x: Any) => `## ${x.title}\n${x.text}`).join("\n\n")}

${CRAFT}
- The last line of the footer ends with: Design by <a href="https://swiftlift.app" target="_blank" rel="noopener">SwiftLift.app</a>
- Keep the document under 16,000 tokens.`));
  const half = row(v).qc.half as string | undefined;
  if (half) content.push(txt(`You already wrote the first part below and were cut off. Continue from the exact next character, no repetition, no comment, until </html>.\n\n${half}`));
  const out = await claude(DESIGN, "low", "You are a senior web designer and front-end developer. Every page you make looks made for one client only.", content, 32000);
  if (half) out.text = half + out.text;
  if (out.stop === "time" && !half) {
    await save(id, v, { qc: { half: out.text } }, out);
    return void (await next({ action: "build", id, v }));
  }
  await save(id, v, { qc: { half: null } });
  await store(id, v, out);
  await next({ action: "look", id, v, n: 0 });
}
async function store(id: string, v: string, out: Used & { text: string; stop: string }) {
  const a = out.text.search(/<!DOCTYPE html/i), b = out.text.toLowerCase().lastIndexOf("</html>");
  if (a < 0 || b < a || out.stop === "max_tokens") throw new Error(`page cut off (${out.stop}, ${out.outTok})`);
  const html = out.text.slice(a, b + 7).replace(/<head([^>]*)>/i, `<head$1><meta name="robots" content="noindex, nofollow">`);
  await save(id, v, { html, status: "building" }, out);
}

// 3. Look at the finished page like a customer would, on both screens, next to the old site.
async function look(id: string, v: string, n: number) {
  const { p, row } = await load(id);
  const { plan, looks = [], old = [] } = row(v).qc;
  const url = `https://swiftlift.app/pv/${id}/${v}?n=${n}-${Date.now()}`;
  const d = await screens("NEW PAGE desktop", url, "desktop", 8);
  const m = await screens("NEW PAGE phone", url, "mobile", 7);
  if (!d.length || !m.length) throw new Error("could not take the pictures");
  const c: Block[] = [...d, ...m, ...(Array.isArray(old) ? old.slice(0, 4).map((b: Any) => (b.type === "text" ? txt(b.text.replace("THEIR WEBSITE TODAY", "THEIR OLD SITE")) : b)) : [])];
  if (usable(plan.logo?.url)) c.push(txt("THE REAL LOGO:"), imgUrl(plan.logo.url));
  c.push(txt(`You are the design director who decides if this goes to ${p.business_name}. Be hard to please. The concept was: ${plan[v].idea}
Judge only what the pictures show. A slider shows one slide, that is fine.
"stop" lists basic errors that may never reach a client: logo missing, wrong, unreadable against its background or too small; text unreadable or covering a face; overlapping, cut-off or overflowing text; broken or missing image; big empty holes.
Scores 1 to 10 (8 = a good studio would sign it, 5 = template): fresh (beside the old site it is plainly new), brand (cover the logo and it is still clearly this business), craft (layout, type, spacing, footer), calm (decoration does not fight the content).
Return only JSON: {"stop":[],"fresh":0,"brand":0,"craft":0,"calm":0,"fixes":["the 3 to 6 changes that matter most, concrete, with where"]}`));
  const out = await claude(JUDGE, "medium", "You review website designs. You are precise and never flatter.", c, 9000);
  const r = asJson(out.text);
  const pass = !r.stop.length && [r.fresh, r.brand, r.craft, r.calm].every((x: number) => x >= PASS);
  const done = pass || n >= MAX_FIX;
  await save(id, v, {
    qc: { looks: [...looks, { n, ...r, pass }], shots: [...d, ...m] },
    ...(done ? { status: pass ? "ready" : "failed", error: pass ? null : JSON.stringify(r).slice(0, 900), finished_at: new Date().toISOString() } : {}),
  }, out);
  if (!done) await next({ action: "fix", id, v, n: n + 1 });
}

// 4. Repair what the director saw.
async function fix(id: string, v: string, n: number) {
  const { row } = await load(id);
  const { html, qc } = row(v);
  const last = qc.looks.at(-1);
  const c: Block[] = [...(qc.shots || [])];
  c.push(txt(`The design director sent your page back.
MUST FIX: ${JSON.stringify(last.stop)}
SCORES: fresh ${last.fresh}, brand ${last.brand}, craft ${last.craft}, calm ${last.calm} (each needs ${PASS})
CHANGES: ${JSON.stringify(last.fixes)}
Concept: ${qc.plan[v].idea}
Logo: ${JSON.stringify(qc.plan.logo)}

Fix these and keep what already works. Return only edits, each exactly in this form, as many as needed:
<<<<<<< FIND
text copied exactly from the current page, long enough to appear only once
=======
replacement
>>>>>>> END

${CRAFT}

CURRENT PAGE
${html}`));
  const out = await claude(DESIGN, "medium", "You are a senior web designer and front-end developer.", c, 24000);
  let page = html as string, ok = 0, missed = 0;
  for (const e of out.text.matchAll(/<{7} FIND\n([\s\S]*?)\n={7}\n([\s\S]*?)\n?>{7} END/g)) {
    if (page.split(e[1]).length === 2) { page = page.replace(e[1], () => e[2]); ok++; } else missed++;
  }
  if (!ok) throw new Error(`no edit applied (${missed} missed, ${out.stop})`);
  await save(id, v, { html: page, qc: { edits: [...(qc.edits || []), { n, ok, missed }] } }, out);
  await next({ action: "look", id, v, n });
}

Deno.serve(async (req) => {
  const b = await req.json().catch(() => ({}));
  const secret = await cfg("ingest_secret");
  if (!secret || b.secret !== secret) return json({ error: "unauthorized" }, 401);
  if (b.action === "redo") {
    EdgeRuntime.waitUntil(next({ action: b.step, id: b.id, v: b.v, n: 0 }));
    return json({ ok: true });
  }
  if (b.action === "run") {
    const { data: p, error } = await db.from("projects").insert({ client_email: "sony@bluluma.com", client_name: "LAB TEST", business_name: b.business, source_url: b.website, brand: "swiftlift", status: "previews_expired", source_app: "lab", project_type: "redesign", notes: "LAB TEST, not a real client" }).select("id").single();
    if (error) return json({ error: error.message }, 500);
    await db.from("auto_previews").insert(["A", "B"].map((version) => ({ project_id: p.id, version, status: "building", model: DESIGN, qc: {}, started_at: new Date().toISOString() })));
    EdgeRuntime.waitUntil(next({ action: "brief", id: p.id }));
    return json({ ok: true, id: p.id });
  }
  const jobs: Record<string, () => Promise<unknown>> = { brief: () => brief(b.id), build: () => build(b.id, b.v), look: () => look(b.id, b.v, b.n), fix: () => fix(b.id, b.v, b.n) };
  const job = jobs[b.action];
  if (!job) return json({ error: "unknown action" }, 400);
  EdgeRuntime.waitUntil(job().catch(async (e) => {
    console.error("[lab]", b.action, e);
    let q = db.from("auto_previews").update({ status: "failed", error: `${b.action}: ${String(e?.message || e)}`.slice(0, 900), finished_at: new Date().toISOString() }).eq("project_id", b.id);
    if (b.v) q = q.eq("version", b.v);
    await q;
  }));
  return json({ ok: true });
});
