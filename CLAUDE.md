# Blue Valley website: notes for Claude

Static site for www.goyalbluevalley.com (Goyal & Co. plots near Sanand). No packages and no root `package.json`: Vercel must not run a build. Every push to `main` goes live within minutes.

- **Edit `pages/` and `index.html`, then run `node scripts/build.mjs`.** It makes the inner pages, `sitemap.xml`, `llms.txt` and the marked parts of `index.html`. Never edit those by hand.
- **Prices live only in the table in `index.html`.** Business details live in `config.js`; run the build after changing it.
- **Before every pull request: `node scripts/seo-verify.mjs`.**
- **This repository is public.** No keys, and no real Search Console, Analytics or enquiry figures in files, commits, pull requests or logs.
- Facts, wording about who runs the site, and the owner's decisions: [docs/SEO_AGENT.md](docs/SEO_AGENT.md). They apply to people's changes too.
- Log every SEO change in [docs/seo-log.md](docs/seo-log.md).
- Weekly automation: [docs/SEO_AGENT_SETUP.md](docs/SEO_AGENT_SETUP.md), `.github/workflows/seo-agent.yml`.
- The Supabase project and the code tables are shared with other micro-sites. Do not change them for this site alone.
