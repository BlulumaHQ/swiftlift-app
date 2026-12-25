// Preview engine v4, lab copy. Builds homepage concepts the way the live flow will, but never emails anyone.
//   run  {secret, website, business, brand} → project (status previews_expired, source_app "lab"); SwiftLift gets A+B, SwiftSite only A
//   tick {secret} → collects finished model answers and moves every open version one step on. Call it about once a minute.
//   Steps: brief → photos (OpenAI remakes their small photos) → check → build → look → fix → look … Model calls go through the Message Batches API: half price, and nothing
//   waits here, so the 2 s CPU and 400 s limits that used to kill builds no longer matter.
//   Viewed at swiftlift.app/pv/<projectId>/<A|B>.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { liveImages, scrape } from "../_shared/scrape.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const BASE = Deno.env.get("SUPABASE_URL")!;
const SELF = `${BASE}/functions/v1/preview-lab`;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DESIGN = "claude-opus-5-6"; // idea + page
const JUDGE = "claude-sonnet-5-6"; // looks at the screenshots
const MAX_FIX = 3;
const EXAMPLE = "https://raw.githubusercontent.com/BlulumaHQ/swiftlift-app/main/lab-pages/mainland.html"; // hand-made, the owner gave it 9 of 10
const BUCKET = `${BASE}/storage/v1/object/public/preview-assets`;

const cfg = async (k: string) => (await db.from("app_config").select("value").eq("key", k).maybeSingle()).data?.value ?? null;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

// deno-lint-ignore no-explicit-any
type Any = any;
type Block = { type: "text"; text: string } | { type: "image"; source: Record<string, string> };
type Used = { model: string; inTok: number; outTok: number };
type Out = Used & { text: string; stop: string };
const txt = (text: string): Block => ({ type: "text", text });
const imgUrl = (url: string): Block => ({ type: "image", source: { type: "url", url } });

async function api(path: string, body?: unknown): Promise<Response> {
  const key = Deno.env.get("ANTHROPIC_API_KEY") || (await cfg("anthropic_api_key"));
  const r = await fetch(path.startsWith("http") ? path : `https://api.anthropic.com/v1/messages/batches${path}`, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw new Error(`batches ${r.status}: ${(await r.text()).slice(0, 400)}`);
  return r;
}
// Hand a question over; a later tick picks up the answer and gives it to AFTER[step].
async function ask(id: string, v: string, step: string, n: number, model: string, effort: string, system: string, content: Block[], max: number) {
  const params = { model, max_tokens: max, output_config: { effort }, system, messages: [{ role: "user", content }] };
  const b = await (await api("", { requests: [{ custom_id: `${step}-${v}`, params }] })).json();
  await save(id, v, { qc: { job: { batch: b.id, step, n, at: new Date().toISOString() } } });
}
async function answer(batch: string): Promise<Out | null> {
  const b = await (await api(`/${batch}`)).json();
  if (b.processing_status !== "ended") return null;
  const line = JSON.parse((await (await api(b.results_url)).text()).trim().split("\n")[0]);
  if (line.result.type !== "succeeded") throw new Error(`answer ${line.result.type}: ${JSON.stringify(line.result.error || {}).slice(0, 400)}`);
  const m = line.result.message;
  return { model: m.model, inTok: m.usage.input_tokens, outTok: m.usage.output_tokens, stop: m.stop_reason, text: m.content.filter((c: Any) => c.type === "text").map((c: Any) => c.text).join("") };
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

const CRAFT = `CRAFT RULES (a page that breaks one is rejected)
Brand (the owner of the studio rejects pages mostly for this)
- The logo sets the taste. Look at its colours, the weight and shape of its letters, and how formal or friendly it is. Everything on the page must look as if the same designer drew it. Fresh comes from layout, scale, space, photography and one good idea, NOT from loud colour or a novelty typeface.
- Colour: the logo's own colours and close relatives of them (a lighter tint, a deeper shade), white, one dark, plus ONE small accent for buttons and highlights. The accent comes from something real in their photos (a warning light, a sign, a tool, a leaf) and covers about 5% of the page. Big photographs and the deep brand shade carry the page; light sections give it air between them. Loud saturated blocks one after another are wrong, and so is a page that is mostly empty white.
- Type: the headline face is a sibling of the logo lettering (geometric logo, geometric headline; classic serif logo, a serif or a very quiet sans). Never an extra-wide, ultra-black, bubbly, novelty or retro display face unless the logo itself is drawn that way. Put logo and headline side by side in your mind: if they argue, change the headline.
- If they have no logo, set the business name in the header in the headline face, plain, one colour. Do not invent a mark.
- One idea per page, taken from this client's own trade, story, place or equipment, that could not carry a competitor's logo.
- The first letter or mark of the logo returns quietly in at least two places (list bullets, one very large faint mark, the favicon). Use their real logo file, or the same letter set in the headline face. Never redraw a logo.
- Never draw light beams, stripes, glows, shadows or shapes on top of a photo, and no tilted panels. The idea lives in the photos and the words; nobody has to notice it as a decoration.
- Simple flat SVG is allowed for ONE explaining diagram or one quiet strip. Everything else is photography and type.
- The logo appears exactly as it is and must be plainly readable. A logo with white or pale lettering goes on a dark header, a dark logo on a light header. No filters or boxes to rescue it.
Desktop and phone are two designs, and each must pass on its own
- Design the phone page (390px) on purpose, not as a squeezed desktop: its own hero composition, its own photo crop (object-position on the subject), order of sections and type scale (h1 34 to 44px, h2 26 to 32px, body 16 to 17px, 20px side margin, 56 to 72px between sections).
- The phone's first screen holds a slim header, headline, one line, button and a real part of a photo. A photo box always has an explicit aspect-ratio or height, so it can never collapse into an empty colour block.
- On phones: no text panel over a photo that hides its subject, no two strongly coloured sections in a row, no table wider than the screen, no wall of cards. Long lists become short rows. No taller than about 9 screens.
Pictures
- Photography does most of the work. Hero photos and at least two later photos run edge to edge or fill half the screen. Never shrink a strong photo into a small box with empty space around it.
- Every image is listed with its real pixel size. Never show one wider than its own pixels, except a phone or desktop hero made for that place. Under 900px wide is never full width; under 400px is a small detail at most. Keep every photo's proportions (object-fit:cover or height:auto), above all with people in it.
- Text on a photo stands on the calm part of that photo (sky, lawn, water, wall), never on the subject. If the calm part is on the other side, change the layout.
- Badges and logos of other organizations (insurers, associations, awards): only if at least 400px wide, shown at half that or less; otherwise well-set text. Never redraw anyone's logo.
- Phone header: logo, a round 46px call button with only a phone icon, then the menu button. Never the full number. On desktop the number stays on one line.
Hero
- Desktop height clamp(540px,80svh,750px).
- A full-width slider of three photo slides. Slide 1 is the scene made for this client, their own subject at its most impressive. Desktop and phone use their own file through <picture>. Each slide has its own headline, one line, button, and its own reveal that comes from the subject (a lid opening as a circle, water rising from the bottom, a door sliding, a blade cutting diagonally). 7 seconds each; instead of dots, short text labels with a thin progress line, 44px or taller, all reachable without waiting.
- On the desktop hero one quiet reaction to the mouse (the photo shifts a few pixels, a light glows). On load, a half-second to one-second logo reveal, once per session.
- A device used on slide 1 is not repeated on the photo slides, and not copied again by the section below.
- The finished first screen is there within 0.6 seconds of loading, with no element flying in from off-screen.
- Text never covers a face. Do not crop through lettering on signs in a photo. Give text a real gradient behind it, not a grey veil over the whole photo.
Page
- Homepage of a multi-page site: 6 to 8 sections, each a different layout. Never three equal icon cards. The page has a rhythm of light section, photo section, deep section, light section.
- One section lets the visitor DO something useful with the client's own facts: pick a city or service and see the real price, move a slider and see what happens, choose a problem and get the right service, compare two of their services. Only with facts from their site. It must sit beside its own result on phones too, so both are visible at once. If their facts allow no such thing, make a beautiful large chooser of their services with photos instead.
- Type: two families from Google Fonts. Two large figures never stand so close that they read as one number. Good display faces by character: classic serif (Libre Caslon Text, Ibarra Real Nova, Petrona, Newsreader, Alegreya, Bitter, Zilla Slab, Besley), sturdy and industrial (Barlow Condensed, Saira Condensed, Big Shoulders Display, Antonio, Teko, Archivo), clean and friendly (Bricolage Grotesque, Familjen Grotesk, Sora, Figtree, Outfit, Hanken Grotesk, Onest). Never Fraunces, Playfair Display, Inter, Poppins, Montserrat, Roboto, DM Sans, Space Grotesk, Crimson Pro or Albert Sans. Headline 44 to 88px on desktop, body 17 to 19px, nothing under 15px. No tracked uppercase labels above headings, no numbered eyebrows, no italic accent word.
- No gradients on text, no purple or blue glow, no glass cards, no cream with terracotta unless the logo is.
- Decoration never follows the visitor down the page or competes with the content. Movement lives in the hero, on hover and in one gentle reveal. Respect prefers-reduced-motion.
- Footer is designed: a full-width closing scene that finishes the idea, with a photo or the deep brand shade, the phone number or main action very large, a short form if they have one, then their real logo file across the full width if it is wide enough, links and credit. Never plain columns. Do not retype the logo in another font as a big wordmark.
- Header logo: a wide logo 56 to 64px tall on desktop and 44 to 50px on phones, header up to 92px and 72px. A round, square or tall logo 88 to 112px on desktop and 64 to 76px on phones; it may hang over the hero edge. flex:none. Its lettering must be readable. The logo is never used as a slider handle or tiny ornament.
Facts
- Nothing that goes out of date: no "open now", "opens Friday", holiday closing notices, sales or event dates copied from the old site. Regular weekly hours only.
- Only facts given. Never invent numbers, awards, reviews, names, dates or promises. If there are no reviews, there is no review section. If a person or place has no photo, leave the photo out by design; never a "coming soon" tile or empty box.
- Leave behind what belongs to the old website only: its copyright year (use the current year, ${new Date().getFullYear()}), the credit of its web designer, "powered by" lines, notices about past dates.
- When there are few photos, the page still needs one or two sections with real presence: a very large true figure, a price list set beautifully, a tinted full-width band. Clean but plain is not enough.
- Headlines say what the customer gets, in plain confident words. No "elevate", "unlock", "seamless", "world-class", and no "not X, but Y".
Code
- One self-contained HTML file, CSS in one style tag, a few lines of plain JS. Google Fonts allowed. Only the image URLs listed. Links are href="#" with preventDefault, never dead jumps.
- Content is visible without scroll events: reveals start visible if JS fails, and nothing important waits at opacity 0.
- When location.search contains "still", the slider stays on slide 1, there is no logo intro, and every reveal is already finished (this is how pages are photographed).
- No horizontal overflow at 360px. Mobile menu works. Buttons 44px or taller. No loading="lazy". There are at least 16px between a headline and the text under it. No emoji, no lorem ipsum, no square-bracket notes.`;

const PHOTOS = `NEW PHOTOS ("shots", made by an image model before the page is written; this decides whether the page beats the old website)
Order 6 to 8. Each is {"key":"short-name","use":"where it goes","size":"2048x1024|1536x1024|1024x1536","from":["urls of their own photos to rebuild, or empty"],"prompt":"60 to 130 words"}.
- "hero-d" (2048x1024) and "hero-m" (1024x1536) are the same slide-1 scene composed twice. hero-d: the subject complete in the right half, the left half calm and darker for a headline. hero-m: the subject complete across the lower third, the upper half calm for the headline.
- Then one or two wide shots for the other slides (2048x1024, subject in the right 60%, calm left), and two to four for sections (1536x1024).
- Best source is THEIR OWN photo: list it in "from", and ask to restore it as a sharp professional photograph of the very same subject: same vehicle, building, tool, machine or place, same shape and colours, extended only with natural surroundings, at the best light of the day for it. A plain daytime snapshot may move to dusk or low golden sun if that suits the brand. Say which half stays calm.
- With "from" empty: the trade at work. Hands, tools, materials, a worker from behind or the side with no recognisable face, the kind of home or street of their city. It may not pretend to be their shop, their staff, their vehicle, their finished work, a customer or a before and after result.
- Photos with recognisable real people are never rebuilt or changed. Use them as they are, at their own size, and never put them in "from".
- Image models invent small lettering. Always end with: "No text, no lettering, no logos, no signs, no number plates." Only when their name stands large on a vehicle or building and is easy to read, ask to keep that one name exactly and remove all small lettering.
- Every prompt says: real working photograph, natural colour, 35mm lens, slightly imperfect, no HDR. All shots share one light and colour mood that belongs to the logo colours. Never dirt, waste, injury or anything a customer would not like to see.
- Two shots never show the same subject from the same side.`;

async function load(id: string) {
  const { data: p } = await db.from("projects").select("*").eq("id", id).single();
  const { data: rows } = await db.from("auto_previews").select("*").eq("project_id", id);
  return { p: p as Any, row: (v: string) => rows!.find((r: Any) => r.version === v) as Any };
}
async function save(id: string, v: string, patch: Record<string, Any>, used?: Used) {
  const { data } = await db.from("auto_previews").select("input_tokens,output_tokens,qc").eq("project_id", id).eq("version", v).single();
  const r = data as Any;
  const usage = [...(r.qc?.usage || []), ...(used ? [[used.model, used.inTok, used.outTok]] : [])];
  const cost = usage.reduce((t: number, [m, i, o]: Any) => t + (m.startsWith(DESIGN) ? i * 2 + o * 10 : i + o * 5) / 1e6, 0);
  await db.from("auto_previews").update({
    ...patch,
    qc: { ...r.qc, ...(patch.qc || {}), usage },
    cost_usd: cost,
    input_tokens: (r.input_tokens || 0) + (used?.inTok || 0),
    output_tokens: (r.output_tokens || 0) + (used?.outTok || 0),
  }).eq("project_id", id).eq("version", v);
}
async function next(body: Record<string, unknown>) {
  const secret = await cfg("ingest_secret");
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(SELF, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, secret }) });
      await r.body?.cancel();
      if (r.status !== 429 || i > 3) return;
    } catch (e) { // several businesses at once: the platform says how long to wait
      const m = String((e as Error)?.message || e);
      if (i > 3 || !/rate limit/i.test(m)) throw e;
      await new Promise((ok) => setTimeout(ok, Math.min(Number(m.match(/after (\d+)ms/)?.[1]) || 20000, 65000) + Math.random() * 4000));
      continue;
    }
    await new Promise((ok) => setTimeout(ok, 20000));
  }
}
// The client's pictures move to our own storage first. Old sites serve them over plain http, block other
// sites from showing them, or go offline; a preview must not break because of that.
async function keepImages(id: string, list: Any[]): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  await Promise.all(list.filter((i) => usable(i.src)).slice(0, 24).map(async (i, n) => {
    try {
      const r = await fetch(i.src, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36" }, signal: AbortSignal.timeout(15000) });
      const type = (r.headers.get("content-type") || "").split(";")[0].trim();
      const ext = ({ "image/jpeg": "jpg", "image/jpg": "jpg", "image/pjpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[type];
      if (!r.ok || !ext) return void (await r.body?.cancel());
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength > 4_900_000) return; // too big for the reader; the address stays theirs if it is https
      const path = `made/${id}/own-${n}.${ext}`;
      const { error } = await db.storage.from("preview-assets").upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : type, upsert: true });
      if (!error) map[i.src] = `${BUCKET}/${path}`;
    } catch (e) { console.error("[own]", i.src, String((e as Error)?.message || e)); }
  }));
  return map;
}
const usable = (u?: string | null) => !!u && !/\.(svg|avif|ico)(\?|$)/i.test(u);

// 1. Study the business and find two ideas that could belong to nobody else.
async function brief(id: string) {
  const { p } = await load(id);
  const two = p.brand !== "swiftsite";
  const s = await scrape(p.source_url);
  const live = (await liveImages(s.images)).filter((i) => i.ok).map(({ src, alt, w, h }) => ({ src, alt, w, h }));
  const own = await keepImages(id, s.logo && !live.some((i) => i.src === s.logo) ? [...live, { src: s.logo }] : live);
  const images = live.map((i) => ({ ...i, src: own[i.src] || i.src })).filter((i) => i.src.startsWith("https://"));
  // Old stylesheets still name logo files that are long gone: only an address that answers with a picture counts.
  const real = async (u: string) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(10000) }); await r.body?.cancel(); return r.ok && /^image\//.test(r.headers.get("content-type") || ""); } catch { return false; } };
  s.logo = (s.logo && own[s.logo]) || (s.logo?.startsWith("https://") && (await real(s.logo)) ? s.logo : null);
  const size = (i: Any) => (i.w ? `${i.w}x${i.h}px${i.w < 900 ? ", too small for a hero" : ""}` : "size unknown");
  const old = await screens("THEIR WEBSITE TODAY", p.source_url, "desktop", 4);
  const content: Block[] = [...old];
  const lead = (i: Any) => (/may be the logo/.test(i.alt || "") ? 0 : 1);
  [...images].sort((a, b) => lead(a) - lead(b)).filter((i) => usable(i.src)).slice(0, 16).forEach((i) => content.push(txt(`IMAGE ${i.src} [${size(i)}] (alt: ${i.alt || "none"})`), imgUrl(i.src)));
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
"brand":{"lettering":"describe the logo letters: serif or sans, weight, width, corners, mood","palette":["every hex in the logo, most used first"],"personality":"3 plain adjectives","story":"the most specific true thing about them","old_look":"one sentence"},
"photos":[{"url":"","shows":"","focus":"where the face or subject sits, e.g. right third","quality":"hero|section|skip"}],
"A":CONCEPT${two ? `,"B":CONCEPT` : ""}}
CONCEPT = {"name":"","idea":"one sentence: the visual idea and where in their story it comes from","feel":"","shots":[SHOT],"colour":"hex values with roles and rough share of the page, each traced to the logo","fonts":["display","text"],"why_fonts":"what the display face shares with the logo lettering","phone":"how the phone first screen is composed, and its photo crop","hero":"slide by slide: shot key, exact headline, line, button, reveal","do":"the section where the visitor does something, and the exact facts it uses","sections":["6 to 8 entries: layout, content, exact heading"],"details":"2 or 3 crafted details made from the idea","footer":"the closing scene"}

${two ? `A is the calm, premium one. B sells: it asks what the visitor needs right under the hero, gives every service its own button, and ends in a short form. They must look like two different designers worked for the same client: different idea, typefaces, colour proportions, slide-1 composition, first photo, section layouts, headings and footer. Both keep to the logo's colours and character; they differ in idea, layout and proportion, never by one of them getting loud.` : `One concept only: calm, premium and clearly theirs, with an obvious way to call or ask for a quote in the hero.`}
Before answering, test each concept: put a competitor's logo on it. If it still works, replace the idea. Then hold it beside their website today: if a customer could prefer the old one on a desktop or on a phone, make it stronger.

${PHOTOS}

${CRAFT}`));
  await save(id, "A", { qc: { site: { ...s, images }, old } });
  await ask(id, "A", "brief", 0, DESIGN, "high", "You are an award-winning brand and web designer, known for restraint: your pages look new and expensive, and unmistakably like the client.", content, 32000);
}
async function gotBrief(id: string, _v: string, _n: number, out: Out) {
  const { row } = await load(id);
  const { site, old } = row("A").qc;
  const plan = asJson(out.text);
  await save(id, "A", { qc: { plan, job: null } }, out);
  if (row("B")) await save(id, "B", { qc: { plan, site, old } });
  await Promise.all(["A", "B"].filter((v) => row(v)).map((v) => next({ action: "photos", id, v })));
}

// 2. Make the photos. n = round: 0 makes all, 1 makes the refused ones again. A tick comes back until they are there.
type Shot = { key: string; use: string; size: string; from: string[]; prompt: string; path?: string; state?: "new" | "ok" | "again" | "out" };
const exists = async (path: string) => (await fetch(`${BUCKET}/${path}`, { method: "HEAD" })).ok;
async function photos(id: string, v: string, n: number) {
  const { row } = await load(id);
  const { plan, site, tries = 0 } = row(v).qc;
  let shots = row(v).qc.shotList as Shot[] | undefined;
  if (!shots) {
    const known = new Set(site.images.map((i: Any) => i.src));
    shots = (plan[v].shots || []).slice(0, 8).map((x: Shot) => ({ ...x, key: x.key.replace(/[^a-z0-9-]/gi, "-"), size: /^(2048x1024|1536x1024|1024x1536)$/.test(x.size) ? x.size : "1536x1024", from: (x.from || []).filter((u) => known.has(u) && usable(u)).slice(0, 3), state: "again" }));
  }
  const make = shots!.filter((x) => x.state === "again");
  if (make.length) {
    for (const x of make) { x.path = `made/${id}/${v}-${x.key}-${n}.jpg`; x.state = "new"; }
    await save(id, v, { qc: { shotList: shots, tries: 0, job: { retry: "photos", n, at: new Date().toISOString() } } });
    await Promise.all(make.map((x) => next({ action: "photo", path: x.path, prompt: x.prompt, from: x.from, size: x.size })));
    return;
  }
  const fresh = shots!.filter((x) => x.state === "new");
  const there = await Promise.all(fresh.map((x) => exists(x.path!)));
  if (there.includes(false) && tries < 5) return void (await save(id, v, { qc: { tries: tries + 1, job: { retry: "photos", n, at: new Date().toISOString() } } }));
  fresh.forEach((x, i) => { if (!there[i]) x.state = "out"; });
  await save(id, v, { qc: { shotList: shots } });
  const c: Block[] = fresh.filter((_, i) => there[i]).flatMap((x) => [...x.from.flatMap((u) => [txt(`THEIR ORIGINAL for ${x.key}`), imgUrl(u)]), txt(`MADE: ${x.key} (${x.use}). Asked for: ${x.prompt}`), imgUrl(`${BUCKET}/${x.path}`)]);
  if (!c.length) return void (await next({ action: "build", id, v }));
  c.push(txt(`These photos were made for a real business's website. Check each one like a careful photo editor.
Refuse one if: any readable or garbled lettering, phone number, badge or plate was invented or misspelt; a rebuilt vehicle, building or machine is no longer the same as in the original (other colour, other shape, missing or doubled parts); hands, limbs, animals or tools are wrong; an object floats or is impossible; it looks like a computer image; the side that should be calm is busy; the main subject is cut off; it shows something customers would not like to see.
A plain surface where the original had small lettering is right, not an error. A speck or tiny mark nobody could read at full size, a car maker's shape without a readable badge, or a subject that only touches the frame edge a little are not reasons to refuse.
${n ? "This is a second try. Refuse only what an ordinary visitor or an expert customer of this trade would notice within five seconds." : ""}
A better prompt is simpler than the last one: fewer objects, one clear action, the subject smaller in the frame with space around it. When a person, hand or tool was the fault, the better prompt leaves that out completely (the machine alone, the tree alone, the finished tidy place) instead of asking for it again.
Return only JSON: {"photos":[{"key":"","ok":true,"why":"","prompt":"when refused: the complete better prompt, otherwise empty"}]}`));
  await ask(id, v, "check", n, JUDGE, "medium", "You check photographs before they are published. You are precise.", c, 12000);
}
async function gotCheck(id: string, v: string, n: number, out: Out) {
  const { row } = await load(id);
  const shots = row(v).qc.shotList as Shot[];
  for (const c of asJson(out.text).photos || []) {
    const x = shots.find((s) => s.key === c.key && s.state === "new");
    if (!x) continue;
    x.state = c.ok ? "ok" : n < (x.key.startsWith("hero") ? 2 : 1) ? "again" : "out"; // a page cannot live without its hero
    if (x.state === "again" && c.prompt) x.prompt = c.prompt;
  }
  shots.forEach((x) => { if (x.state === "new") x.state = "out"; });
  await save(id, v, { qc: { shotList: shots, checks: [...(row(v).qc.checks || []), asJson(out.text).photos], job: null } }, out);
  await next(shots.some((x) => x.state === "again") ? { action: "photos", id, v, n: n + 1 } : { action: "build", id, v });
}

// 3. Write one page from its concept.
async function build(id: string, v: string) {
  const { p, row } = await load(id);
  const { plan, site } = row(v).qc;
  const other = plan[v === "A" ? "B" : "A"];
  const pics = (plan.photos || []).filter((x: Any) => x.quality !== "skip" && usable(x.url) && site.images.some((i: Any) => i.src === x.url)).slice(0, 8);
  const content: Block[] = [];
  if (usable(plan.logo?.url)) content.push(txt("THE LOGO:"), imgUrl(plan.logo.url));
  pics.forEach((x: Any) => content.push(txt(`PHOTO ${x.url} | ${x.shows} | subject: ${x.focus}`), imgUrl(x.url)));
  const shots = ((row(v).qc.shotList || []) as Shot[]).filter((x) => x.state === "ok");
  shots.forEach((x) => content.push(txt(`NEW PHOTO "${x.key}" ${BUCKET}/${x.path} | ${x.size}px | for: ${x.use}`), imgUrl(`${BUCKET}/${x.path}`)));
  APPROVED.forEach((u, i) => content.push(txt(`LEVEL TO REACH, picture ${i + 1}: a page for another client that the studio owner scored 9 of 10`), imgUrl(u)));
  const example = await (await fetch(EXAMPLE)).text();
  content.push(txt(`Write the homepage for ${p.business_name}. Output only the HTML document.

YOUR CONCEPT
${JSON.stringify(plan[v], null, 1)}

LOGO: ${JSON.stringify(plan.logo)}
BRAND: ${JSON.stringify(plan.brand)}

${other ? `A SECOND DESIGNER IS DOING THIS, so stay away from it: ${other.idea} Fonts: ${other.fonts.join(" + ")}. Hero: ${JSON.stringify(other.hero)}` : ""}

NEW PHOTOS made for this page (use every one, large; a shot in the concept that is not listed here could not be made, so design without it):
${shots.map((x) => `${BUCKET}/${x.path}  [${x.size}px] ${x.key}: ${x.use}`).join("\n") || "none"}
THEIR OWN IMAGES (nothing else is allowed; when a new photo shows the same thing, use the new one):
${site.images.map((i: Any) => `${i.src}  [${i.w ? `${i.w}x${i.h}px` : "size unknown"}]`).join("\n")}
MENU: ${site.nav.join(" | ")}
PHONE: ${site.phones.join(", ") || "not given"}  EMAIL: ${site.emails.join(", ") || "not given"}  SOCIAL: ${site.socials.join(" ") || "none"}
LANGUAGE: same as their site.

THEIR CONTENT
${site.text}
${site.pages.map((x: Any) => `## ${x.title}\n${x.text}`).join("\n\n")}

${CRAFT}
- The last line of the footer ends with: ${p.brand === "swiftsite" ? `Website by <a href="https://swiftsite.ca" target="_blank" rel="noopener">SwiftSite</a>` : `Design by <a href="https://swiftlift.app" target="_blank" rel="noopener">SwiftLift.app</a>`}
- Keep the document under 19,000 tokens.

CODE OF THE 9 OF 10 PAGE. Study how it is made: photo sizes, separate phone layout, slider, progress labels, reveals, how the useful section works, spacing. Reach that level of finish. Do NOT copy its look: your page has other typefaces, other colours, other reveals, another useful section, other section layouts and order, another footer. Someone who sees both must not guess they came from the same place.
${example}`));
  await ask(id, v, "build", 0, DESIGN, "high", "You are a senior web designer and front-end developer. Every page you make looks made for one client only.", content, 60000);
}
async function gotBuild(id: string, v: string, _n: number, out: Out) {
  await store(id, v, out);
  await next({ action: "look", id, v, n: 0 });
}
async function store(id: string, v: string, out: Out) {
  const a = out.text.search(/<!DOCTYPE html/i), b = out.text.toLowerCase().lastIndexOf("</html>");
  if (a < 0 || b < a || out.stop === "max_tokens") throw new Error(`page cut off (${out.stop}, ${out.outTok})`);
  const html = out.text.slice(a, b + 7).replace(/<head([^>]*)>/i, `<head$1><meta name="robots" content="noindex, nofollow">`)
    .replace(/<\/head>/i, "<style>h1+p,h2+p,h3+p{margin-top:16px}</style></head>"); // safety net: text never sticks to the headline above it
  await save(id, v, { html, status: "building", qc: { job: null } }, out);
}

// 4. Look at the finished page like a customer would. Desktop and phone are judged apart and must both pass.
const REF = `${BUCKET}/shots`;
const APPROVED = [`${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-1.jpg`, `${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-2.jpg`, `${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-4.jpg`, `${REF}/f1774917-4fb9-41f1-8621-19a97c3f5d62/mobile-1.jpg`, `${REF}/f1774917-4fb9-41f1-8621-19a97c3f5d62/mobile-4.jpg`];
const REJECTED = [`${REF}/8400dc00-f709-4210-8b45-f46557adcf55/mobile-1.jpg`, `${REF}/63551e0c-01e5-49ae-a35f-da9c4b966aca/desktop-1.jpg`, `${REF}/73349acb-eac8-4ce8-838d-4eb1a52802a1/mobile-1.jpg`];
async function look(id: string, v: string, n: number) {
  const { p, row } = await load(id);
  const { plan, old = [], pics = {} } = row(v).qc;
  const url = `https://swiftlift.app/pv/${id}/${v}?still=1&n=${n}-${Date.now()}`;
  // A picture that fails is tried again at the next tick; the one that worked is kept.
  for (const [k, label, max] of [["desktop", "NEW PAGE desktop", 8], ["mobile", "NEW PAGE phone", 9]] as const) {
    if (!pics[k]?.length) pics[k] = await screens(label, url, k, max);
  }
  await save(id, v, { qc: { pics } });
  if (!pics.desktop?.length || !pics.mobile?.length) {
    const waits = (row(v).qc.waits || 0) + 1;
    if (waits > 8) throw new Error("could not take the pictures");
    return void (await save(id, v, { qc: { waits, job: { retry: "look", n, at: new Date().toISOString() } } }));
  }
  const c: Block[] = [];
  APPROVED.forEach((u, i) => c.push(txt(`REFERENCE ${i + 1}: another client's page the studio owner scored 9 of 10. This is what 9 looks like`), imgUrl(u)));
  REJECTED.forEach((u, i) => c.push(txt(`REFERENCE ${APPROVED.length + i + 1}: a page the studio owner REJECTED (${i ? "uglier than the client's old website: white and empty, photos shrunk into boxes, looks like a document. This is a 4" : "colour too bold, typeface does not go with the logo"})`), imgUrl(u)));
  c.push(...pics.desktop, ...pics.mobile, ...(Array.isArray(old) ? old.slice(0, 4).map((b: Any) => (b.type === "text" ? txt(b.text.replace("THEIR WEBSITE TODAY", "THEIR OLD SITE")) : b)) : []));
  if (usable(plan.logo?.url)) c.push(txt("THE REAL LOGO:"), imgUrl(plan.logo.url));
  c.push(txt(`You are the design director who decides if this goes to ${p.business_name}. Be hard to please. The concept was: ${plan[v].idea}
Judge only the NEW PAGE pictures, and judge the desktop page and the phone page separately, as if they were two pieces of work. A good desktop page never makes up for a weak phone page.
Tiny lettering that is part of the logo artwork itself is not an error. A carousel that peeks at the right edge is not an error. A slider shows one slide, that is fine. The studio has agreed on the photographs, some of them made or rebuilt by AI: do not ask for other or "real" photographs, and do not question the facts, judge how the page uses them.
"stop" lists basic errors that may never reach a client: logo missing, wrong, unreadable against its background or too small; text unreadable or covering a face or the subject of a photo; overlapping, cut-off or overflowing text; broken or missing image; empty holes or plain colour blocks where a photo should be; colours that clash with the logo.
Scores 1 to 10 (8 = a good studio would sign it, 5 = template), for each screen: match (colour and typeface belong to this logo; compare with the references), fresh (beside the old site it is plainly new), craft (layout, type, spacing, footer; 7 = clean and professional with only remarks of taste left, under 7 only when you name a flaw a customer would notice), calm (nothing shouts, colour is under control).
"beats_old": put the first screen and the whole page beside THEIR OLD SITE. true only if the business owner would clearly prefer the new one at first glance, on that screen. A full-width photo on the old site against a small or missing one on the new page is false. When in doubt, false.
Return only JSON: {"desktop":{"beats_old":false,"why":"one sentence","stop":[],"match":0,"fresh":0,"craft":0,"calm":0},"phone":{"beats_old":false,"why":"","stop":[],"match":0,"fresh":0,"craft":0,"calm":0},"fixes":["the 3 to 6 changes that matter most, concrete, each starting with Desktop:, Phone: or Both:"]}
Fixes repair or remove. Never ask for the concept to be drawn, explained or made more visible, and never for new decoration: a page gets better by taking away what looks odd.`));
  await ask(id, v, "look", n, JUDGE, "medium", "You review website designs. You are precise and never flatter.", c, 16000);
}
type Side = { beats_old: boolean; stop: string[]; match: number; fresh: number; craft: number; calm: number };
const marks = (s: Side) => [s.match, s.fresh, s.craft, s.calm];
const sum = (s: Side) => marks(s).reduce((a, b) => a + b);
// Calibrated on Sony's own verdicts (2026-12-24): he passed pages with craft 6 on one screen when both
// screens beat the old site and nothing was broken. Craft 6 on both screens still fails.
const passes = (s: Side) => s.beats_old === true && !s.stop.length && Math.min(s.match, s.fresh, s.calm) >= 7 && s.craft >= 6 && sum(s) / 4 >= 7.5;
async function gotLook(id: string, v: string, n: number, out: Out) {
  const { row } = await load(id);
  const { looks = [], pics } = row(v).qc;
  const r = asJson(out.text) as { desktop: Side; phone: Side; fixes: string[] };
  const pass = passes(r.desktop) && passes(r.phone) && Math.max(r.desktop.craft, r.phone.craft) >= 7;
  const done = pass || n >= MAX_FIX;
  // Keep the best round, not the last one. The weaker screen decides.
  const worth = (s: Side) => sum(s) - 2 * s.stop.length - (s.beats_old ? 0 : 4);
  const score = Math.min(worth(r.desktop), worth(r.phone)) + (worth(r.desktop) + worth(r.phone)) / 100;
  const best = row(v).qc.best as { score: number; html: string; n: number } | undefined;
  const html = row(v).html as string;
  const keep = pass || !best || score >= best.score ? { score, html, n } : best;
  await save(id, v, {
    ...(done ? { html: keep.html, status: pass ? "ready" : "failed", error: pass ? null : JSON.stringify(r).slice(0, 900), finished_at: new Date().toISOString() } : {}),
    qc: { looks: [...looks, { n, ...r, pass }], shots: [...pics.desktop, ...pics.mobile], pics: {}, waits: 0, job: null, best: done ? { score: keep.score, n: keep.n } : keep },
  }, out);
  if (!done) await next({ action: "fix", id, v, n: n + 1 });
}

// 5. Repair what the director saw.
async function fix(id: string, v: string, n: number) {
  const { row } = await load(id);
  const { html, qc } = row(v);
  const last = qc.looks.at(-1);
  const c: Block[] = [...(qc.shots || [])];
  c.push(txt(`The design director sent your page back.
Desktop and phone must each pass on their own: clearly better than the old website, no errors, nothing under 7, an average of 7.5.
DESKTOP: ${JSON.stringify(last.desktop)}
PHONE: ${JSON.stringify(last.phone)}
CHANGES: ${JSON.stringify(last.fixes)}
Concept: ${qc.plan[v].idea}
Logo: ${JSON.stringify(qc.plan.logo)}
Images you may use: the ones already in the page, and ${((qc.shotList || []) as Shot[]).filter((x) => x.state === "ok").map((x) => `${BUCKET}/${x.path} (${x.key}, ${x.size})`).join(", ")}

Fix these and keep what already works. Return only edits, each exactly in this form, as many as needed:
<<<<<<< FIND
text copied exactly from the current page, long enough to appear only once
=======
replacement
>>>>>>> END

${CRAFT}

CURRENT PAGE
${html}`));
  await ask(id, v, "fix", n, DESIGN, "medium", "You are a senior web designer and front-end developer.", c, 60000);
}
async function gotFix(id: string, v: string, n: number, out: Out) {
  const { row } = await load(id);
  const { html, qc } = row(v);
  let page = html as string, ok = 0, missed = 0;
  for (const e of out.text.matchAll(/<{7} FIND\n([\s\S]*?)\n={7}\n([\s\S]*?)\n?>{7} END/g)) {
    if (page.split(e[1]).length === 2) { page = page.replace(e[1], () => e[2]); ok++; } else missed++;
  }
  if (!ok) throw new Error(`no edit applied (${missed} missed, ${out.stop})`);
  await save(id, v, { html: page, qc: { job: null, edits: [...(qc.edits || []), { n, ok, missed }] } }, out);
  await next({ action: "look", id, v, n });
}

// photo {path, prompt, from: [urls], size, clear}: OpenAI remakes the client's own small photo at full size (or makes a new one when
// "from" is empty) and stores it in preview-assets/<path>. Never used on pictures of real people. copy {path, url}: keeps a file as it is.
async function photo(b: Any) {
  const form = new FormData();
  const args: Record<string, string> = { model: "gpt-image-2.5-flare", prompt: b.prompt, size: b.size || "1536x1024", quality: "high", ...(b.clear ? { background: "transparent", output_format: "webp" } : { output_format: "jpeg", output_compression: "88" }) };
  for (const [k, v] of Object.entries(args)) form.append(k, v);
  for (const [i, u] of (b.from || []).entries()) {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`photo ${u}: ${r.status}`);
    form.append("image[]", new Blob([await r.arrayBuffer()], { type: r.headers.get("content-type") || "image/png" }), `${i}.png`);
  }
  const edit = !!b.from?.length;
  const r = await fetch(`https://api.openai.com/v1/images/${edit ? "edits" : "generations"}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`, ...(edit ? {} : { "content-type": "application/json" }) },
    body: edit ? form : JSON.stringify({ ...args, ...(args.output_compression ? { output_compression: 88 } : {}) }),
    signal: AbortSignal.timeout(300000),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${d.error?.message}`);
  const bytes = Uint8Array.from(atob(d.data[0].b64_json), (c) => c.charCodeAt(0));
  const { error } = await db.storage.from("preview-assets").upload(b.path, bytes, { contentType: b.clear ? "image/webp" : "image/jpeg", upsert: true });
  if (error) throw error;
  console.log("[photo]", b.path, JSON.stringify(d.usage || {}));
}
// The picture account is empty or at its spend limit: every page would get weak stand-ins, so stop the page and say why.
async function outOfMoney(path: string, e: Any) {
  if (!/spend limit|insufficient_quota|exceeded your current quota|billing/i.test(String(e?.message || e))) return false;
  const [, id, v] = String(path).match(/^made\/([0-9a-f-]{36})\/([AB])-/) || [];
  if (id) await db.from("auto_previews").update({ status: "failed", error: "photos: the OpenAI account is at its spend limit; raise it, then run this page again", finished_at: new Date().toISOString() }).eq("project_id", id).eq("version", v);
  return true;
}
async function copy(b: Any) {
  const r = await fetch(b.url);
  if (!r.ok) throw new Error(`copy ${r.status}`);
  const { error } = await db.storage.from("preview-assets").upload(b.path, await r.arrayBuffer(), { contentType: r.headers.get("content-type") || "image/png", upsert: true });
  if (error) throw error;
}

const AFTER: Record<string, (id: string, v: string, n: number, out: Out) => Promise<void>> = { brief: gotBrief, check: gotCheck, build: gotBuild, look: gotLook, fix: gotFix };
const STEP: Record<string, (id: string, v: string, n: number) => Promise<void>> = { brief: (id) => brief(id), photos, build: (id, v) => build(id, v), look, fix };

// One version, one move: pick up its answer if it is there.
async function collect(id: string, v: string) {
  const { row } = await load(id);
  const qc = row(v)?.qc, job = qc?.job;
  if (!job || job.taken) return;
  const out = job.retry ? null : await answer(job.batch);
  if (!job.retry && !out) return;
  // Two ticks may see the same answer; only the one that marks it goes on.
  const { data } = await db.from("auto_previews").update({ qc: { ...qc, job: { ...job, taken: true } } }).eq("project_id", id).eq("version", v).eq("qc->job->>at", job.at).is("qc->job->taken", null).select("version");
  if (!data?.length) return;
  if (job.retry) await STEP[job.retry](id, v, job.n);
  else await AFTER[job.step](id, v, job.n, out!);
}

Deno.serve(async (req) => {
  const b = await req.json().catch(() => ({}));
  const secret = await cfg("ingest_secret");
  if (!secret || b.secret !== secret) return json({ error: "unauthorized" }, 401);
  if (b.action === "run") {
    const brand = b.brand === "swiftsite" ? "swiftsite" : "swiftlift";
    const { data: p, error } = await db.from("projects").insert({ client_email: "sony@bluluma.com", client_name: "LAB TEST", business_name: b.business, source_url: b.website, brand, status: "previews_expired", source_app: "lab", project_type: "redesign", notes: "LAB TEST, not a real client" }).select("id").single();
    if (error) return json({ error: error.message }, 500);
    await db.from("auto_previews").insert((brand === "swiftsite" ? ["A"] : ["A", "B"]).map((version) => ({ project_id: p.id, version, status: "building", model: DESIGN, qc: {}, started_at: new Date().toISOString() })));
    EdgeRuntime.waitUntil(next({ action: "brief", id: p.id, v: "A" }));
    return json({ ok: true, id: p.id });
  }
  if (b.action === "tick") {
    const { data } = await db.from("auto_previews").select("project_id,version").eq("status", "building").not("qc->job->>at", "is", null).limit(20);
    EdgeRuntime.waitUntil(Promise.all((data || []).map((r: Any) => next({ action: "collect", id: r.project_id, v: r.version }))));
    return json({ ok: true, open: data?.length || 0 });
  }
  if (b.action === "photo" || b.action === "copy") {
    EdgeRuntime.waitUntil((b.action === "photo" ? photo(b) : copy(b)).catch(async (e) => { console.error("[photo]", b.path, String(e?.message || e)); if (await outOfMoney(b.path, e)) return; if (b.action === "photo" && !b.again) await next({ ...b, again: true }); }).catch((e) => console.error("[photo]", b.path, String(e?.message || e))));
    return json({ ok: true });
  }
  if (b.action === "page") { // a hand-made page from this repo (lab-pages/), shown on an existing lab row
    const r = await fetch(`https://raw.githubusercontent.com/BlulumaHQ/swiftlift-app/${b.commit}/lab-pages/${b.file}`);
    if (!r.ok) return json({ error: `page ${r.status}` }, 400);
    const { data } = await db.from("projects").select("source_app").eq("id", b.id).single();
    if (data?.source_app !== "lab") return json({ error: "lab projects only" }, 400);
    const { error } = await db.from("auto_previews").update({ html: await r.text(), status: "ready", error: null }).eq("project_id", b.id).eq("version", b.v || "A");
    return json({ ok: !error, error: error?.message });
  }
  const v = b.v || "A";
  const job = b.action === "collect" ? () => collect(b.id, v) : STEP[b.action] ? () => STEP[b.action](b.id, v, b.n || 0) : null;
  if (!job) return json({ error: "unknown action" }, 400);
  EdgeRuntime.waitUntil(job().catch(async (e) => {
    console.error("[lab]", b.action, e);
    await db.from("auto_previews").update({ status: "failed", error: `${b.action}: ${String(e?.message || e)}`.slice(0, 900), finished_at: new Date().toISOString() }).eq("project_id", b.id).eq("version", v);
  }));
  return json({ ok: true });
});
