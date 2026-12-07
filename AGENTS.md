# SwiftLift (swiftlift.app)

This project is no longer connected to Lovable. Edit it directly in this GitHub repo.

- Hosting: Cloudflare Worker `swiftlift` (worker/index.js serves ./dist), deployed by Cloudflare Workers Builds on push to `main`; other branches get preview URLs.
- Backend: Sony's own Supabase project `swiftlift-v2` (czdbnlewbbwbtgjjwute) via src/lib/externalSupabase.ts; edge functions in supabase/functions.
- Secrets live in Supabase / Cloudflare settings, never in this repo.

# Architecture rules

- Keep confirmation spam decisions in the email function before either email is sent; client fields are signals, not enforcement.
- Capture multi-step form honeypots before showing processing screens, because those screens unmount the form.
- Read the public portfolio through an isolated session-free CMS client and one shared home/all component; this keeps catalog reads separate from the site's backend and grouping consistent.