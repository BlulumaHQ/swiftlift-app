// Preview studio: the homepage engine without a fixed layout. Same machinery as preview-lab (Batches API, a tick a minute), other thinking:
//   - no template: each page starts from cards in _shared/directions.ts that the last ten pages did not use, or from something better
//   - it remembers what every page looked like (qc.dna) and the reviewer compares the new page with the latest others. A sibling is redesigned, not patched
//   - the clients' photos are copied into our storage first, so a site that blocks its pictures elsewhere still works
//   run  {secret, sites:[{website, business, brand, cast?}]}  tick {secret}  remake {secret, id, v, notes}. Never emails anyone.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { liveImages, scrape } from "../_shared/scrape.ts";
import { hand, taken, type Dna } from "../_shared/directions.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
const BASE = Deno.env.get("SUPABASE_URL")!;
const SELF = `${BASE}/functions/v1/preview-studio`;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const DESIGN = "claude-opus-5-6"; // idea + page
const JUDGE = "claude-sonnet-5-6"; // looks at the screenshots
const MAX_FIX = 3;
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

const CRAFT = `WHAT EVERY PAGE MUST DO (none of this is about layout; the layout is yours)
Belongs to them
- The logo sets the taste: its colours and close relatives, the character of its letters. A page may be bold or quiet, but it must look as if the same hand drew logo and page. No logo: the business name set plainly in the headline face. Never redraw or invent a logo, never put a filter or box on it. Pale lettering stands on dark, dark lettering on light, and it is plainly readable at a comfortable size.
- Everything comes from this client's own trade, story, place or equipment. If a competitor's name could go on it, it is not finished.
- Only facts given. Never invent numbers, awards, reviews, names, dates, prices or promises. No reviews given: no review section. No "coming soon", no empty boxes. Leave out the old site's copyright year (use ${new Date().getFullYear()}), its web designer's credit and notices about past dates.
- A client photo stands with a named project, address, product model or person only when its own description or file name proves it is that one.
Is a pleasure to use
- Desktop and phone are two compositions of the same idea. On the phone (390px) the idea must be alive too, with its own crop and order, not a stack of leftovers. First phone screen: the idea, one plain line that says what they do and where, and a way to act. Phone header: logo, a round 46px call button with only an icon, menu. Everything at least 15px, tap targets 44px, no sideways overflow at 360px, about 9 phone screens at most.
- What they do, where, and how to reach them is clear within three seconds. The phone number is easy to find; how large it is, and where, is a design decision.
- Text is always readable and never covers a face or the subject. Lines never overlap. No blank holes. A photo box always has an explicit aspect-ratio or height. Never enlarge a photo beyond its own pixels; keep its proportions; do not crop through heads, animals or lettering.
- Movement has a reason. The finished first screen is there within 0.8 seconds. Everything is visible without scripts and in a still full-page picture: nothing important waits at opacity 0, and pinned or scroll-driven scenes must also look complete when they do not move. Respect prefers-reduced-motion.
- If the page has something to operate, it works on touch and keyboard, shows its result next to it, and uses only their facts.
Is made by a master
- Type: Google Fonts, two families, chosen for this client. Tired choices are out: Inter, Poppins, Montserrat, Roboto, DM Sans, Playfair Display, Fraunces, Space Grotesk. Real scale contrast. Fine spacing. Real quotes and dashes where the language uses them.
- No stock habits: small tracked label above every heading, three equal icon cards, numbered eyebrows, gradient text, glows, glass, one italic accent word, coloured stripe on cards, "not X but Y", "elevate", "seamless".
- Other organizations' badges: only if at least 400px wide, shown at half that; otherwise well-set text.
Code
- One self-contained HTML file: one style tag, plain JS (up to about 6 KB), Google Fonts, inline SVG, only the image URLs listed. Use what browsers can really do: clip-path, mask, mix-blend-mode, grid overlap, 3D transforms, position:sticky, scroll-driven animation inside @supports, canvas. Links are href="#" with preventDefault. No loading="lazy". No emoji, no placeholder text, no square-bracket notes.`;

const PHOTOS = `NEW PHOTOS ("shots", made by an image model before the page is written)
Order 3 to 6, only what the idea needs, each at the size and crop its place needs. {"key":"short-name","use":"where it goes and how large","size":"2048x1024|1536x1024|1024x1024|1024x1536","clear":false,"from":["urls of their own photos to rebuild, or empty"],"prompt":"60 to 130 words"}
- "clear": true gives one object cut out on a transparent background, complete, nothing cropped, no shadow on the ground. Use it for cut-out ideas.
- Say in every prompt how the picture is composed for ITS place: where the subject stands, which part stays calm if words go there, seen from where. Do not fall into "subject right, calm left" by habit. If the first screen needs another crop on phones, order that shot too.
- Best source is THEIR OWN photo: list it in "from" and ask to restore it as a sharp professional photograph of the very same subject, same shape and colours, in the best light of the day for it.
- With "from" empty: the trade at work, its materials, tools, places. Never pretend to show their shop, staff, vehicle, finished work, a customer or a before and after result.
- Photos with recognisable real people are never rebuilt. Use them as they are.
- The owner knows this trade and spots mistakes at once. Prefer things that are hard to get wrong: materials, finished objects, places, hands resting on or holding one thing. No two parts that must fit exactly, no machine in the middle of a cut.
- End each prompt with: "No text, no lettering, no logos, no signs, no number plates." Only when their name stands large and readable on a vehicle or building, ask to keep that one name exactly.
- Real working photograph, natural colour, slightly imperfect, no HDR. One light and colour mood for all. Two shots never show the same subject from the same side.`;

// Pages made lately, newest first: what they were built from and how they look.
async function recent(notId: string, max: number): Promise<{ id: string; dna: Dna; first?: string; last?: string }[]> {
  const { data } = await db.from("auto_previews").select("project_id,created_at,dna:qc->dna,shots:qc->shots").not("qc->dna", "is", null).neq("project_id", notId).order("created_at", { ascending: false }).limit(max);
  return (data || []).map((x: Any) => {
    const urls = ((x.shots || []) as Any[]).map((b) => b?.source?.url).filter((u) => u && /desktop-/.test(u));
    return { id: x.project_id, dna: x.dna, first: urls[0], last: urls.at(-1) };
  });
}
// Their pictures, copied to our storage. Sites that refuse to show pictures elsewhere, or that go offline, no longer break the page.
async function mirror<T extends { src: string }>(id: string, list: T[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  await Promise.all(list.map(async (x, i) => {
    try {
      const r = await fetch(x.src, { headers: { Referer: new URL(x.src).origin, "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
      const type = (r.headers.get("content-type") || "").split(";")[0];
      if (!r.ok || !type.startsWith("image/")) return;
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength > 6e6) return;
      const path = `own/${id}/${i}.${type.includes("svg") ? "svg" : type.split("/")[1].replace("jpeg", "jpg")}`;
      const { error } = await db.storage.from("preview-assets").upload(path, bytes, { contentType: type, upsert: true });
      if (!error) map.set(x.src, `${BUCKET}/${path}`);
    } catch (e) { console.warn("[mirror]", x.src, String(e)); }
  }));
  return map;
}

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
  await fetch(SELF, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, secret: await cfg("ingest_secret") }) });
}
const usable = (u?: string | null) => !!u && !/\.(svg|avif|ico)(\?|$)/i.test(u);

// 1. Study the business and find two ideas that could belong to nobody else.
async function brief(id: string) {
  const { p } = await load(id);
  const two = p.brand !== "swiftsite";
  const s = await scrape(p.source_url);
  const found = (await liveImages(s.images)).filter((i) => i.ok).slice(0, 40).map(({ src, alt, w, h }) => ({ src, alt: `${alt} ${decodeURIComponent(src.split("/").pop() || "").slice(0, 60)}`.trim(), w, h }));
  if (s.logo && !found.some((i) => i.src === s.logo)) found.push({ src: s.logo, alt: "logo", w: 0, h: 0 });
  const ours = await mirror(id, found);
  const images = found.map((i) => ({ ...i, src: ours.get(i.src) || i.src }));
  if (s.logo) s.logo = ours.get(s.logo) || s.logo;
  const { cast = {}, notes = "" } = (await load(id)).row("A").qc || {};
  const others = await recent(id, 12);
  const size = (i: Any) => (i.w ? `${i.w}x${i.h}px${i.w < 900 ? ", too small for a hero" : ""}` : "size unknown");
  const old = await screens("THEIR WEBSITE TODAY", p.source_url, "desktop", 4);
  const content: Block[] = [...old];
  images.filter((i) => usable(i.src)).slice(0, 14).forEach((i) => content.push(txt(`IMAGE ${i.src} [${size(i)}] (alt: ${i.alt || "none"})`), imgUrl(i.src)));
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
"thinking":"four first-screen ideas in one line each, as different from each other as possible, then which one would make the owner say wow and why. Drop the one everybody would think of first",
"A":CONCEPT${two ? `,"B":CONCEPT` : ""}}
CONCEPT = {"name":"","idea":"one sentence: the idea and where in their story it comes from","wow":"the one moment a visitor would show to somebody else, described so exactly that a developer can build it","dna":{"hero":"card key or your own two-word name","footer":"","nav":"","flow":"","type":"","ground":"","delight":"","summary":"what the page looks like in 20 words: first screen, rhythm, ending"},"shots":[SHOT],"colour":"hex values with roles and share of the page, traced to the logo","fonts":["display","text"],"first_screen":"desktop: exact composition, what is where and how large, exact words, what moves","phone":"the phone's own first screen and what changes further down","sections":["5 to 8 entries: composition, content, exact heading. No two composed alike"],"details":"2 or 3 crafted details","ending":"how the page ends"}

HOW TO WORK
You are free. There is no house style and no standard page. The owner of the studio looks at ten of our pages in a row and wants to say "wow" ten times, each time for another reason. He sent the last ones back because they were good but all the same: a headline at the left on a wide photo with three slides, a big statement with a year, a list of services in huge letters, a photo beside a colour block, and a phone number across the whole footer. A small price is no reason for a small idea.
These cards are only to get you started. Combine, bend or replace them; your own idea is welcome when it is stronger. ${notes ? `The art director says about this one: ${notes}` : ""}

${hand(others.slice(0, 10).map((o) => o.dna), cast)}

LATEST PAGES WE MADE. Yours may not resemble any of them in first screen, rhythm, type, colour balance or ending:
${taken(others.map((o) => o.dna))}

${two ? `A and B must look like two studios worked for the same client: nothing in their dna is the same.` : `One concept.`}
Test it: cover the logo. Could it be one of the pages above, or any other company's? Then start again. Hold it beside their website today: if a customer could prefer the old one, make it stronger.

${PHOTOS}

${CRAFT}`));
  await save(id, "A", { qc: { site: { ...s, images }, old } });
  await ask(id, "A", "brief", 0, DESIGN, "high", "You are an award-winning art director. People recognise your work because no two pieces look alike, and each could only belong to that one client.", content, 32000);
}
async function gotBrief(id: string, _v: string, _n: number, out: Out) {
  const { row } = await load(id);
  const { site, old } = row("A").qc;
  const plan = asJson(out.text);
  await save(id, "A", { qc: { plan, dna: { ...plan.A.dna, font: plan.A.fonts?.[0] }, job: null } }, out);
  if (row("B")) await save(id, "B", { qc: { plan, site, old, dna: { ...plan.B.dna, font: plan.B.fonts?.[0] } } });
  await Promise.all(["A", "B"].filter((v) => row(v)).map((v) => next({ action: "photos", id, v })));
}

// 2. Make the photos. n = round: 0 makes all, 1 makes the refused ones again. A tick comes back until they are there.
type Shot = { key: string; use: string; size: string; clear?: boolean; from: string[]; prompt: string; path?: string; state?: "new" | "ok" | "again" | "out" };
const exists = async (path: string) => (await fetch(`${BUCKET}/${path}`, { method: "HEAD" })).ok;
async function photos(id: string, v: string, n: number) {
  const { row } = await load(id);
  const { plan, site, tries = 0 } = row(v).qc;
  let shots = row(v).qc.shotList as Shot[] | undefined;
  if (!shots) {
    const known = new Set(site.images.map((i: Any) => i.src));
    shots = (plan[v].shots || []).slice(0, 6).map((x: Shot) => ({ ...x, key: x.key.replace(/[^a-z0-9-]/gi, "-"), size: /^(2048x1024|1536x1024|1024x1024|1024x1536)$/.test(x.size) ? x.size : "1536x1024", from: (x.from || []).filter((u) => known.has(u) && usable(u)).slice(0, 3), state: "again" }));
  }
  const make = shots!.filter((x) => x.state === "again");
  if (make.length) {
    for (const x of make) { x.path = `made/${id}/${v}-${x.key}-${n}-${Date.now().toString(36)}.${x.clear ? "webp" : "jpg"}`; x.state = "new"; }
    await save(id, v, { qc: { shotList: shots, tries: 0, job: { retry: "photos", n, at: new Date().toISOString() } } });
    await Promise.all(make.map((x) => next({ action: "photo", path: x.path, prompt: x.prompt, from: x.from, size: x.size, clear: !!x.clear })));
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
Refuse one if: any readable or garbled lettering, phone number, badge or plate was invented or misspelt; a rebuilt vehicle, building or machine is no longer the same as in the original (other colour, other shape, missing or doubled parts); hands, limbs, animals or tools are wrong; an object floats or is impossible; it looks like a computer image; a cut-out has leftovers of its background or a missing part; the main subject is cut off; it shows something customers would not like to see.
A plain surface where the original had small lettering is right, not an error. A speck or tiny mark nobody could read at full size, a car maker's shape without a readable badge, or a subject that only touches the frame edge a little are not reasons to refuse.
${n ? "This is a second try. Refuse only what an ordinary visitor or an expert customer of this trade would notice within five seconds." : ""}
A better prompt is simpler than the last one: fewer objects, one clear action, the subject smaller in the frame with space around it.
Return only JSON: {"photos":[{"key":"","ok":true,"why":"","prompt":"when refused: the complete better prompt, otherwise empty"}]}`));
  await ask(id, v, "check", n, JUDGE, "medium", "You check photographs before they are published. You are precise.", c, 12000);
}
async function gotCheck(id: string, v: string, n: number, out: Out) {
  const { row } = await load(id);
  const shots = row(v).qc.shotList as Shot[];
  for (const c of asJson(out.text).photos || []) {
    const x = shots.find((s) => s.key === c.key && s.state === "new");
    if (!x) continue;
    x.state = c.ok ? "ok" : n < (x === shots[0] ? 2 : 1) ? "again" : "out"; // a page cannot live without its hero
    if (x.state === "again" && c.prompt) x.prompt = c.prompt;
  }
  shots.forEach((x) => { if (x.state === "new") x.state = "out"; });
  await save(id, v, { qc: { shotList: shots, checks: [...(row(v).qc.checks || []), asJson(out.text).photos], job: null } }, out);
  await next(shots.some((x) => x.state === "again") ? { action: "photos", id, v, n: n + 1 } : { action: "build", id, v });
}

// 3. Write one page from its concept.
async function build(id: string, v: string, n = 0) {
  const { p, row } = await load(id);
  const { plan, site } = row(v).qc;
  const other = plan[v === "A" ? "B" : "A"];
  const pics = (plan.photos || []).filter((x: Any) => x.quality !== "skip" && usable(x.url) && site.images.some((i: Any) => i.src === x.url)).slice(0, 8);
  const content: Block[] = [];
  if (usable(plan.logo?.url)) content.push(txt("THE LOGO:"), imgUrl(plan.logo.url));
  pics.forEach((x: Any) => content.push(txt(`PHOTO ${x.url} | ${x.shows} | subject: ${x.focus}`), imgUrl(x.url)));
  const shots = ((row(v).qc.shotList || []) as Shot[]).filter((x) => x.state === "ok");
  shots.forEach((x) => content.push(txt(`NEW PHOTO "${x.key}" ${BUCKET}/${x.path} | ${x.size}px | for: ${x.use}`), imgUrl(`${BUCKET}/${x.path}`)));
  content.push(txt(`Write the homepage for ${p.business_name}. Output only the HTML document.

YOUR CONCEPT
${JSON.stringify(plan[v], null, 1)}

LOGO: ${JSON.stringify(plan.logo)}
BRAND: ${JSON.stringify(plan.brand)}

${other ? `A SECOND DESIGNER IS DOING THIS, so stay away from it: ${other.idea} Fonts: ${other.fonts.join(" + ")}. First screen: ${other.first_screen}` : ""}

${row(v).qc.again ? `YOUR FIRST VERSION WAS SENT BACK. ${row(v).qc.again}\nDo not repair it. Compose the page anew.` : ""}

OUR LATEST PAGES, which yours may not resemble:
${taken((await recent(id, 10)).map((o) => o.dna))}

NEW PHOTOS made for this page (a shot in the concept that is not listed here could not be made, so design without it):
${shots.map((x) => `${BUCKET}/${x.path}  [${x.size}px${x.clear ? ", cut out, transparent" : ""}] ${x.key}: ${x.use}`).join("\n") || "none"}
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
- Spend your effort on the first screen, the wow moment and the ending: they must be flawless on desktop and phone. Work out positions and sizes for 1440x900, 1280x720 and 390x844 before you write them.
- Keep the document under 24,000 tokens.`));
  await ask(id, v, "build", n, DESIGN, "high", "You are the best designer-developer in the studio. You write pages by hand that win awards, and every one looks made for one client only.", content, 60000);
}
async function gotBuild(id: string, v: string, _n: number, out: Out) {
  await store(id, v, out);
  await next({ action: "look", id, v, n: _n });
}
async function store(id: string, v: string, out: Out) {
  const a = out.text.search(/<!DOCTYPE html/i), b = out.text.toLowerCase().lastIndexOf("</html>");
  if (a < 0 || b < a || out.stop === "max_tokens") throw new Error(`page cut off (${out.stop}, ${out.outTok})`);
  const html = out.text.slice(a, b + 7).replace(/<head([^>]*)>/i, `<head$1><meta name="robots" content="noindex, nofollow">`);
  await save(id, v, { html, status: "building", qc: { job: null } }, out);
}

// 4. Look at the finished page like a customer would. Desktop and phone are judged apart and must both pass.
const REF = `${BUCKET}/shots`;
const APPROVED = [`${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-1.jpg`, `${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-2.jpg`, `${REF}/6f9af8c2-4faf-4b30-aca5-8caae0784c6a/desktop-4.jpg`, `${REF}/f1774917-4fb9-41f1-8621-19a97c3f5d62/mobile-1.jpg`, `${REF}/f1774917-4fb9-41f1-8621-19a97c3f5d62/mobile-4.jpg`];
const REJECTED = [`${REF}/8400dc00-f709-4210-8b45-f46557adcf55/mobile-1.jpg`, `${REF}/63551e0c-01e5-49ae-a35f-da9c4b966aca/desktop-1.jpg`, `${REF}/73349acb-eac8-4ce8-838d-4eb1a52802a1/mobile-1.jpg`];
async function look(id: string, v: string, n: number) {
  const { p, row } = await load(id);
  const { plan, old = [], pics = {} } = row(v).qc;
  const url = `https://swiftlift.app/pv/${id}/${v}?n=${n}-${Date.now()}`;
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
  APPROVED.forEach((u, i) => c.push(txt(`REFERENCE ${i + 1}: another client's page the studio owner scored 9 of 10. It shows the level of finish, not a layout to repeat`), imgUrl(u)));
  const others = (await recent(id, 8)).filter((o) => o.first).slice(0, 6);
  others.forEach((o, i) => { c.push(txt(`OUR OTHER PAGE ${i + 1}, first screen`), imgUrl(o.first!)); if (o.last && o.last !== o.first) c.push(txt(`OUR OTHER PAGE ${i + 1}, ending`), imgUrl(o.last)); });
  REJECTED.forEach((u, i) => c.push(txt(`REFERENCE ${APPROVED.length + i + 1}: a page the studio owner REJECTED (${i ? "uglier than the client's old website: white and empty, photos shrunk into boxes, looks like a document. This is a 4" : "colour too bold, typeface does not go with the logo"})`), imgUrl(u)));
  c.push(...pics.desktop, ...pics.mobile, ...(Array.isArray(old) ? old.slice(0, 4).map((b: Any) => (b.type === "text" ? txt(b.text.replace("THEIR WEBSITE TODAY", "THEIR OLD SITE")) : b)) : []));
  if (usable(plan.logo?.url)) c.push(txt("THE REAL LOGO:"), imgUrl(plan.logo.url));
  c.push(txt(`You are the design director who decides if this goes to ${p.business_name}. Be hard to please. The concept was: ${plan[v].idea}
Judge only the NEW PAGE pictures, and judge the desktop page and the phone page separately, as if they were two pieces of work. A good desktop page never makes up for a weak phone page.
Tiny lettering that is part of the logo artwork itself is not an error. A carousel that peeks at the right edge is not an error. A slider shows one slide, that is fine. A pinned scene that shows one state is fine if it looks complete.
"stop" lists basic errors that may never reach a client: logo missing, wrong, unreadable against its background or too small; text unreadable or covering a face or the subject of a photo; overlapping, cut-off or overflowing text; broken or missing image; empty holes or plain colour blocks where a photo should be; colours that clash with the logo.
Scores 1 to 10 (8 = a good studio would sign it, 5 = template), for each screen: wow (would the owner stop and show this to somebody? 9 = an idea nobody has seen for this trade, perfectly made; 7 = handsome but expected; 5 = seen a hundred times), match (colour and typeface belong to this logo; compare with the references), fresh (beside the old site it is plainly new), craft (layout, type, spacing, footer), calm (nothing fights for attention; bold is welcome when it is in control).
"sibling": put the first screen, the rhythm and the ending beside OUR OTHER PAGES. true if the owner could say "same layout again" about any of them, even with other colours and photos; "sibling_why" says what is the same. Common habits count: headline left on a wide photo with slide controls, giant phone number as the ending, services as a list of huge words, statement plus big year.
"beats_old": put the first screen and the whole page beside THEIR OLD SITE. true only if the business owner would clearly prefer the new one at first glance, on that screen. A full-width photo on the old site against a small or missing one on the new page is false. When in doubt, false.
Return only JSON: {"desktop":{"beats_old":false,"why":"one sentence","stop":[],"match":0,"fresh":0,"craft":0,"calm":0,"wow":0},"phone":{"beats_old":false,"why":"","stop":[],"match":0,"fresh":0,"craft":0,"calm":0,"wow":0},"sibling":false,"sibling_why":"","fixes":["the 3 to 7 changes that matter most, concrete, each starting with Desktop:, Phone: or Both:"]}`));
  await ask(id, v, "look", n, JUDGE, "medium", "You review website designs. You are precise and never flatter.", c, 16000);
}
type Side = { beats_old: boolean; stop: string[]; match: number; fresh: number; craft: number; calm: number; wow: number; why: string };
const marks = (s: Side) => [s.match, s.fresh, s.craft, s.calm, s.wow];
const sum = (s: Side) => marks(s).reduce((a, b) => a + b);
const passes = (s: Side) => s.beats_old === true && !s.stop.length && Math.min(...marks(s)) >= 7 && s.wow >= 8 && sum(s) / 5 >= 8;
async function gotLook(id: string, v: string, n: number, out: Out) {
  const { row } = await load(id);
  const { looks = [], pics } = row(v).qc;
  const r = asJson(out.text) as { desktop: Side; phone: Side; fixes: string[]; sibling: boolean; sibling_why: string };
  const pass = passes(r.desktop) && passes(r.phone) && !r.sibling;
  const done = pass || n >= MAX_FIX;
  // Keep the best round, not the last one. The weaker screen decides.
  const worth = (s: Side) => sum(s) - 2 * s.stop.length - (s.beats_old ? 0 : 4) - (r.sibling ? 8 : 0);
  const score = Math.min(worth(r.desktop), worth(r.phone)) + (worth(r.desktop) + worth(r.phone)) / 100;
  const best = row(v).qc.best as { score: number; html: string; n: number } | undefined;
  const html = row(v).html as string;
  const keep = pass || !best || score >= best.score ? { score, html, n } : best;
  await save(id, v, {
    ...(done ? { html: keep.html, status: pass ? "ready" : "failed", error: pass ? null : JSON.stringify(r).slice(0, 900), finished_at: new Date().toISOString() } : {}),
    qc: { looks: [...looks, { n, ...r, pass }], shots: [...pics.desktop, ...pics.mobile], pics: {}, waits: 0, job: null, best: done ? { score: keep.score, n: keep.n } : keep },
  }, out);
  if (done) return;
  // Same layout as another page, or nice but ordinary: no patching, a new composition (once).
  if (!row(v).qc.again && (r.sibling || Math.max(r.desktop.wow, r.phone.wow) <= 6)) {
    await save(id, v, { qc: { again: `${r.sibling ? `It looks like another page of ours: ${r.sibling_why}. ` : "It is handsome but expected; nobody would show it to a friend. "}What the director saw: ${r.desktop.why} ${r.phone.why} ${r.fixes.join(" ")}` } });
    return void (await next({ action: "build", id, v, n: n + 1 }));
  }
  await next({ action: "fix", id, v, n: n + 1 });
}

// 5. Repair what the director saw.
async function fix(id: string, v: string, n: number) {
  const { row } = await load(id);
  const { html, qc } = row(v);
  const last = qc.looks.at(-1);
  const c: Block[] = [...(qc.shots || [])];
  c.push(txt(`The design director sent your page back.
Desktop and phone must each pass on their own: clearly better than the old website, no errors, nothing under 7, wow at least 8, an average of 8. Raise what is good to excellent; do not flatten the idea to be safe.
DESKTOP: ${JSON.stringify(last.desktop)}
PHONE: ${JSON.stringify(last.phone)}
CHANGES: ${JSON.stringify(last.fixes)}
Concept: ${qc.plan[v].idea}
The moment that must land: ${qc.plan[v].wow}
${qc.remarks ? `The art director adds, and this comes first: ${qc.remarks}` : ""}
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
async function copy(b: Any) {
  const r = await fetch(b.url);
  if (!r.ok) throw new Error(`copy ${r.status}`);
  const { error } = await db.storage.from("preview-assets").upload(b.path, await r.arrayBuffer(), { contentType: r.headers.get("content-type") || "image/png", upsert: true });
  if (error) throw error;
}

const AFTER: Record<string, (id: string, v: string, n: number, out: Out) => Promise<void>> = { brief: gotBrief, check: gotCheck, build: gotBuild, look: gotLook, fix: gotFix };
const STEP: Record<string, (id: string, v: string, n: number) => Promise<void>> = { brief: (id) => brief(id), photos, build, look, fix };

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
    const ids: string[] = [];
    for (const x of (b.sites || []).slice(0, 12)) {
      const brand = x.brand === "swiftlift" ? "swiftlift" : "swiftsite";
      const { data: p, error } = await db.from("projects").insert({ client_email: "sony@bluluma.com", client_name: "LAB TEST", business_name: x.business, source_url: x.website, brand, status: "previews_expired", source_app: "lab", project_type: "redesign", notes: "LAB TEST, not a real client" }).select("id").single();
      if (error) return json({ error: error.message, ids }, 500);
      // The cast is on record at once, so pages made at the same time keep away from each other.
      await db.from("auto_previews").insert((brand === "swiftsite" ? ["A"] : ["A", "B"]).map((version) => ({ project_id: p.id, version, status: "building", model: DESIGN, qc: { engine: "studio", cast: x.cast || {}, notes: x.notes || "", ...(x.cast && version === "A" ? { dna: x.cast } : {}) }, started_at: new Date().toISOString() })));
      ids.push(p.id);
    }
    EdgeRuntime.waitUntil(Promise.all(ids.map((id) => next({ action: "brief", id, v: "A" }))));
    return json({ ok: true, ids });
  }
  if (b.action === "remake" || b.action === "polish") { // art director's word on a finished page: compose it anew, or improve it
    const v = b.v || "A";
    await save(b.id, v, { status: "building", error: null, qc: b.action === "remake" ? { again: b.notes, best: null, job: null } : { remarks: b.notes, best: null, job: null } });
    await next(b.action === "remake" ? { action: "build", id: b.id, v, n: 1 } : { action: "fix", id: b.id, v, n: 1 });
    return json({ ok: true });
  }
  if (b.action === "tick") {
    const { data } = await db.from("auto_previews").select("project_id,version").eq("status", "building").not("qc->job->>at", "is", null).eq("qc->>engine", "studio").limit(30);
    EdgeRuntime.waitUntil(Promise.all((data || []).map((r: Any) => next({ action: "collect", id: r.project_id, v: r.version }))));
    return json({ ok: true, open: data?.length || 0 });
  }
  if (b.action === "photo" || b.action === "copy") {
    EdgeRuntime.waitUntil((b.action === "photo" ? photo(b) : copy(b)).catch(async (e) => { console.error("[photo]", b.path, String(e?.message || e)); if (b.action === "photo" && !b.again) await next({ ...b, again: true }); }).catch((e) => console.error("[photo]", b.path, String(e?.message || e))));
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
