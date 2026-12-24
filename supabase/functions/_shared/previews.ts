// When a preview link is open. Used by client-journey (the /p/ viewer) and auto-preview (the page itself), so both close together.
import { brandOf } from "./emails.ts";

// SwiftLift previews close 72 hours after they are sent (matches the site FAQ and Terms); SwiftSite stays at 48.
export const noReplyHours = (brand: unknown) => (brandOf(brand as string) === "swiftsite" ? 48 : 72);
export const PREVIEW_STATES = ["previews_sent", "previews_replied", "previews_reopened", "previews_checkin", "previews_expired"];

// deno-lint-ignore no-explicit-any
export function previewOpen(p: Record<string, any>): boolean {
  if (p.paid_at || !PREVIEW_STATES.includes(p.status)) return true; // paid, in revisions, approved, live…
  if (p.status === "previews_expired") return false;
  const exp = p.preview_expires_at ? new Date(p.preview_expires_at).getTime() : new Date(p.previews_sent_at || 0).getTime() + noReplyHours(p.brand) * 3600e3;
  return exp > Date.now();
}

// Short link code: business name plus 6 random characters, e.g. "arbor-body-shop-k7m2qx" (made by the database, see 20261224140000).
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*-[2-9a-z]{6}$/;

// Sony's own link: still opens after the client's link has closed. Never put it in a client email.
// deno-lint-ignore no-explicit-any
export function ownerLink(p: Record<string, any>, url?: string | null): string | undefined {
  if (!url || !p.preview_owner_key || !/\/pv\//.test(url)) return url || undefined;
  return `${url}?k=${p.preview_owner_key}`;
}
