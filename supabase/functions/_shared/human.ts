// Is this form submission from a person? Used before any auto-reply or paid AI preview.
// The Turnstile secret stays in the Cloudflare Worker "human-check" (Sony's account), which checks the token.
const CHECK_URL = "https://human-check.sony-40b.workers.dev/";
const MAX_FORM_AGE_MS = 24 * 60 * 60 * 1000;

/** Why the submission is doubtful (Chinese, for the email to Sony), or null when it looks like a person. */
export async function doubtReason(site: "swiftlift" | "swiftsite", token: unknown, formLoadedAt?: unknown): Promise<string | null> {
  if (typeof formLoadedAt === "number" && Date.now() - formLoadedAt > MAX_FORM_AGE_MS) return "表單開了超過 24 小時才送出";
  if (typeof token !== "string" || !token) return "沒有通過機器人檢查（沒有驗證碼）";
  try {
    const r = await fetch(CHECK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ site, token }),
      signal: AbortSignal.timeout(6000),
    });
    const out = (await r.json()) as { ok?: boolean | null };
    if (out.ok === false) return "沒有通過機器人檢查";
    if (out.ok !== true) console.error("[human-check] could not check", r.status, JSON.stringify(out));
    return null; // passed, or our own check is down: never lose a real lead over that
  } catch (e) {
    console.error("[human-check] unavailable", e);
    return null;
  }
}

/** Signature for the "this is a real customer" link in Sony's email. */
export async function holdSig(secret: string, leadId: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`hold:${leadId}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function holdAction(secret: string | null | undefined, leadId: string | null | undefined) {
  if (!secret || !leadId) return [];
  return [{ label: "這是真客人，開始做 preview", href: `https://swiftlift.app/hold/${leadId}/${await holdSig(secret, leadId)}` }];
}
