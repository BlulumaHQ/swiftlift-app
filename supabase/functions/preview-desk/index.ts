// Preview desk — the counter between a lead and Claude working on Sony's own subscription (no model API).
// auto-preview "start" sends a lead here when its email is on app_config desk_emails; "*" there means every order (Sony 2027-01-01).
//   open   {secret, projectId}          → collects the client's site, pictures and screenshots, and tells n8n
//   claim  {projectId}                  → n8n asks "may I wake Claude for this one?"; yes once per order, within 15 minutes
//   check  {projectId}                  → n8n, 40 minutes later: anything unfinished is closed and Sony is told
//   sweep  {secret}                     → pg_cron, every 5 minutes: orders Claude never picked up, or never finished, are closed and Sony is told
//   mark   {secret, projectId, step}    → stopwatch
//   files  {secret, urls}               → pictures as base64 (the Claude workspace cannot reach our storage directly)
//   shot   {secret, projectId, v}       → real screenshots of the stored page, desktop and phone
//   page   {secret, projectId, v, commit}      → stores pages/<projectId>/<v>.html from that commit
//   Any call with the secret may carry {business}: the client's real name (the SwiftSite form never asks), kept only when we have none.
//   done   {secret, projectId, v, pass, notes} → verdict; when every version has one, auto-preview "finish" emails or tells Sony
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { liveImages, scrape } from "../_shared/scrape.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
// deno-lint-ignore no-explicit-any
type Any = any;
const BASE = Deno.env.get("SUPABASE_URL")!;
const BUCKET = `${BASE}/storage/v1/object/public/preview-assets`;
const N8N = "https://n8n-production-69d1bdd4.up.railway.app/webhook/preview-desk";
const RAW = "https://raw.githubusercontent.com/BlulumaHQ/swiftlift-app";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const db = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cfg = async (k: string) => (await db.from("app_config").select("value").eq("key", k).maybeSingle()).data?.value ?? null;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const now = () => new Date().toISOString();

const row = async (id: string, v = "A") => (await db.from("auto_previews").select("*").eq("project_id", id).eq("version", v).maybeSingle()).data as Any;
async function put(id: string, v: string, qc: Any, patch: Any = {}) {
  const r = await row(id, v);
  await db.from("auto_previews").update({ ...patch, qc: { ...(r?.qc || {}), ...qc } }).eq("project_id", id).eq("version", v);
}
async function mark(id: string, step: string) {
  const r = await row(id);
  await put(id, "A", { marks: [...(r?.qc?.marks || []), [step.slice(0, 60), now()]] });
}
async function post(fn: string, body: Any, ms = 150000) {
  const r = await fetch(`${BASE}/functions/v1/${fn}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, secret: await cfg("ingest_secret") }), signal: AbortSignal.timeout(ms) });
  return r.ok ? await r.json() : null;
}
const shots = async (url: string, strategy: string, max: number) => (await post("preview-shot", { url, strategy, max }).catch(() => null))?.urls || (await post("preview-shot", { url, strategy, max }).catch(() => null))?.urls || [];

// The client's pictures move to our storage: old sites use plain http, block other sites, or go offline.
async function keep(id: string, list: string[]) {
  const map: Record<string, string> = {};
  await Promise.all(list.filter((u) => !/\.(svg|avif|ico)(\?|$)/i.test(u)).slice(0, 24).map(async (u, n) => {
    try {
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36" }, signal: AbortSignal.timeout(15000) });
      const type = (r.headers.get("content-type") || "").split(";")[0].trim();
      const ext = ({ "image/jpeg": "jpg", "image/jpg": "jpg", "image/pjpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[type];
      if (!r.ok || !ext) return void (await r.body?.cancel());
      const bytes = await r.arrayBuffer();
      if (bytes.byteLength > 4_900_000) return;
      const path = `made/${id}/own-${n}.${ext}`;
      const { error } = await db.storage.from("preview-assets").upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : type, upsert: true });
      if (!error) map[u] = `${BUCKET}/${path}`;
    } catch (e) { console.error("[desk] own", u, String((e as Error)?.message || e)); }
  }));
  return map;
}

async function open(id: string) {
  const { data: p } = await db.from("projects").select("*").eq("id", id).single();
  await mark(id, "order received");
  await fetch(N8N, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: id }), signal: AbortSignal.timeout(15000) }).then((r) => r.body?.cancel()).catch((e) => console.error("[desk] n8n", e));
  const gather = async () => {
    const s = await scrape((p as Any).source_url);
    const live = (await liveImages(s.images)).filter((i) => i.ok);
    const own = await keep(id, [...new Set([...live.map((i) => i.src), ...(s.logo ? [s.logo] : [])])]);
    const images = live.map(({ src, alt, w, h }) => ({ src: own[src] || src, alt, w, h })).filter((i) => i.src.startsWith("https://"));
    // Only a picture that really arrived counts as the logo.
    return { ...s, images, logo: (s.logo && own[s.logo]) || null };
  };
  const [site, old, oldPhone] = await Promise.all([gather(), shots((p as Any).source_url, "desktop", 3), shots((p as Any).source_url, "mobile", 1)]);
  await put(id, "A", { site, old, oldPhone });
  await mark(id, "client site collected");
}

async function check(id: string, why = "Claude did not finish in time") {
  const { data: p } = await db.from("projects").select("auto_status").eq("id", id).maybeSingle();
  if (p?.auto_status !== "building") return;
  await db.from("auto_previews").update({ status: "failed", error: why, finished_at: now() }).eq("project_id", id).in("status", ["queued", "building"]);
  await post("auto-preview", { action: "finish", projectId: id });
}

// n8n can be down and the subscription can be out of credit; without this nobody would notice a waiting customer.
const WAKE_MINUTES = 12, FINISH_MINUTES = 40;
export function late(qc: Any, at = Date.now()): string | null {
  if (!qc?.desk) return null;
  const minutes = (at - Date.parse(qc.desk)) / 60e3;
  const awake = (qc.marks || []).some((m: [string, string]) => m[0] === "Claude awake");
  if (!awake && minutes >= WAKE_MINUTES) return `Claude did not start within ${WAKE_MINUTES} minutes (credit used up, or n8n down)`;
  return minutes >= FINISH_MINUTES ? "Claude did not finish in time" : null;
}
async function sweep() {
  const { data } = await db.from("projects").select("id").eq("auto_status", "building").gte("auto_started_at", new Date(Date.now() - 24 * 3600e3).toISOString());
  const closed: string[] = [];
  for (const p of data || []) {
    const why = late((await row(p.id))?.qc);
    if (why) await check(p.id, why), closed.push(p.id);
  }
  return closed;
}

async function files(urls: string[]) {
  return await Promise.all(urls.slice(0, 12).map(async (url) => {
    if (!url.startsWith(`${BUCKET}/`)) return { url, error: "only our own pictures" };
    const r = await fetch(url);
    if (!r.ok) return { url, error: r.status };
    const b = new Uint8Array(await r.arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
    return { url, b64: btoa(s) };
  }));
}

// A sentence in quotation marks must stand word for word in the text collected from the client's site.
const plain = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#?\w+;/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function strangeQuotes(html: string, site: unknown): string[] {
  const s = site as { text?: string; pages?: { text?: string }[] } | null;
  const have = ` ${plain([s?.text || "", ...(s?.pages || []).map((p) => p.text || "")].join(" "))} `;
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ");
  return [...body.matchAll(/(?:“|&ldquo;)([\s\S]{12,700}?)(?:”|&rdquo;)/g)].map((m) => plain(m[1])).filter((q) => q.split(" ").length > 3 && !have.includes(` ${q} `));
}

Deno.serve(async (req) => {
  const b = await req.json().catch(() => ({})) as Any;
  const id = String(b.projectId || "").toLowerCase(), v = b.v === "B" ? "B" : "A";
  try {
    if (!["files", "sweep"].includes(b.action) && !UUID.test(id)) return json({ error: "projectId" }, 400);
    if (b.action === "claim") {
      const r = await row(id);
      if (!r?.qc?.desk || r.qc.claimed || Date.now() - Date.parse(r.qc.desk) > 15 * 60e3) return json({ go: false });
      const { data } = await db.from("auto_previews").update({ qc: { ...r.qc, claimed: now() } }).eq("project_id", id).eq("version", "A").is("qc->claimed", null).select("version");
      if (!data?.length) return json({ go: false });
      await mark(id, "n8n wakes Claude");
      return json({ go: true });
    }
    if (b.action === "check") {
      const r = await row(id);
      if (!r?.qc?.desk || Date.now() - Date.parse(r.qc.desk) < 35 * 60e3) return json({ ok: true, early: true });
      await check(id);
      return json({ ok: true });
    }
    const secret = await cfg("ingest_secret");
    if (!secret || b.secret !== secret) return json({ error: "unauthorized" }, 401);
    // Without this the emails say "your business". A name the lead gave us always wins.
    const business = typeof b.business === "string" ? b.business.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    if (business && UUID.test(id)) await db.from("projects").update({ business_name: business }).eq("id", id).is("business_name", null);
    if (b.action === "sweep") return json({ ok: true, closed: await sweep() });
    if (b.action === "open") {
      EdgeRuntime.waitUntil(open(id).catch(async (e) => { console.error("[desk] open", e); await put(id, "A", { siteError: String(e?.message || e).slice(0, 300) }); }));
      return json({ ok: true });
    }
    if (b.action === "mark") return await mark(id, String(b.step || "")), json({ ok: true });
    if (b.action === "files") return json({ files: await files(b.urls || []) });
    if (b.action === "shot") {
      const url = `https://swiftlift.app/pv/${id}/${v}?still=1&n=${Date.now()}`;
      const [desktop, phone] = await Promise.all([shots(url, "desktop", 8), shots(url, "mobile", 9)]);
      return json({ desktop, phone });
    }
    if (b.action === "page") {
      if (!/^[0-9a-f]{40}$/.test(b.commit || "")) return json({ error: "commit" }, 400);
      const r = await fetch(`${RAW}/${b.commit}/pages/${id}/${v}.html`);
      const html = r.ok ? await r.text() : "";
      if (!/^\s*<!doctype html>/i.test(html) || html.length < 8000 || !/<\/html>\s*$/i.test(html)) return json({ error: `page not complete (${r.status}, ${html.length})` }, 400);
      const strange = strangeQuotes(html, (await row(id, "A"))?.qc?.site);
      if (strange.length) return json({ error: "these quotes are not on the client's website; use a real one or remove them", quotes: strange }, 400);
      const safe = /name=["']robots["']/i.test(html) ? html : html.replace(/<head([^>]*)>/i, `<head$1><meta name="robots" content="noindex, nofollow">`);
      await put(id, v, { commit: b.commit }, { html: safe, status: "building", model: "claude-subscription" });
      return json({ ok: true, length: html.length });
    }
    if (b.action === "done") {
      const r = await row(id, v);
      const pass = b.pass === true && !!r?.html;
      await put(id, v, { notes: b.notes ?? null }, { status: pass ? "ready" : "failed", error: pass ? null : String(b.why || "did not pass the check").slice(0, 500), cost_usd: 0, finished_at: now() });
      await mark(id, `${v} ${pass ? "passed" : "failed"}`);
      await post("auto-preview", { action: "finish", projectId: id });
      return json({ ok: true, pass });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    console.error("[desk]", b.action, e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
