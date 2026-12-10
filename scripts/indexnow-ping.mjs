// IndexNow ping: run after a deploy with `node scripts/indexnow-ping.mjs` (optionally pass URLs as args).
// Reads the live sitemap and submits every URL to IndexNow (Bing, Yandex, Seznam, Naver...).
const HOST = "swiftlift.app";
const KEY = "afe7735ad4584908ae11ce6c73f52093";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

async function sitemapUrls() {
  const res = await fetch(`https://${HOST}/sitemap.xml`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]).filter((u) => u.includes(HOST));
}

const urls = process.argv.length > 2 ? process.argv.slice(2) : await sitemapUrls();
if (!urls.length) { console.error("No URLs found"); process.exit(1); }
const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls.slice(0, 10000) }),
});
console.log(`IndexNow: ${res.status} for ${urls.length} URLs`);
