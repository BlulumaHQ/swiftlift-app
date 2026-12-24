// Takes a full-page picture of a public page (Google PageSpeed, free) and cuts it into screens in the preview-assets bucket.
//   {secret, url, strategy: desktop|mobile, max} → {urls}
// Its own function because cutting pictures uses about 1 s of the 2 s CPU limit.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { ImageMagick, initializeImageMagick, MagickFormat, MagickGeometry } from "npm:@imagemagick/magick-wasm@0.0.30";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cfg = async (k: string) => (await db.from("app_config").select("value").eq("key", k).maybeSingle()).data?.value ?? null;
let ready: Promise<void> | null = null;

Deno.serve(async (req) => {
  const b = await req.json().catch(() => ({}));
  const [secret, key] = await Promise.all([cfg("ingest_secret"), cfg("pagespeed_api_key")]);
  if (!secret || b.secret !== secret) return new Response("{}", { status: 401 });
  const strategy = b.strategy === "mobile" ? "mobile" : "desktop";
  const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?category=performance&strategy=${strategy}&key=${key}&url=${encodeURIComponent(b.url)}`, { signal: AbortSignal.timeout(100000) });
  const raw = await r.text();
  const m = raw.match(/"data":\s*"data:image\/webp;base64,([^"]{20000,})"/); // the full-page one; skips parsing the whole report
  if (!m) return new Response(JSON.stringify({ error: `no picture (${r.status}) ${raw.slice(0, 200)}` }), { status: 502 });
  ready ??= Deno.readFile(new URL("magick.wasm", import.meta.resolve("npm:@imagemagick/magick-wasm@0.0.30"))).then((w) => initializeImageMagick(w));
  await ready;
  const bin = atob(m[1]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const parts: Uint8Array[] = [];
  ImageMagick.read(bytes, (img) => {
    const step = strategy === "mobile" ? Math.round(img.width * 2.1) : Math.round(img.width * 0.95);
    for (let i = 0; i < Math.min(b.max || 8, Math.ceil(img.height / step)); i++) {
      const h = Math.min(step, img.height - i * step);
      if (h < 80) break;
      img.clone((c) => {
        c.crop(new MagickGeometry(0, i * step, img.width, h));
        c.resetPage();
        c.quality = 78;
        c.write(MagickFormat.Jpeg, (o) => void parts.push(o.slice()));
      });
    }
  });
  const dir = `shots/${crypto.randomUUID()}`;
  const urls = await Promise.all(parts.map(async (p, i) => {
    const path = `${dir}/${strategy}-${i + 1}.jpg`;
    const { error } = await db.storage.from("preview-assets").upload(path, p, { contentType: "image/jpeg" });
    if (error) throw error;
    return db.storage.from("preview-assets").getPublicUrl(path).data.publicUrl;
  }));
  return new Response(JSON.stringify({ urls }), { headers: { "Content-Type": "application/json" } });
});
