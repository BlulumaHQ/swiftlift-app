# Architecture rules

- Keep confirmation spam decisions in the email function before either email is sent; client fields are signals, not enforcement.
- Capture multi-step form honeypots before showing processing screens, because those screens unmount the form.
- Read the public portfolio through an isolated session-free CMS client and one shared home/all component; this keeps catalog reads separate from the site's backend and grouping consistent.
- Deploy gate (2027-01-01): push to `main` only starts the site-check Action. It releases to the `release` branch when there is no red, and Cloudflare deploys from `release` (about 5–10 minutes later). After a push, confirm the Action went green before saying it is live. Never push to `release` or use force without Sony's approval.
