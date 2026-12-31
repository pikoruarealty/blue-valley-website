# Blue Valley website

Website for the Blue Valley plotted development in Sanand, near Ahmedabad: an opening flight into the site where scrolling builds a house, a 3D route map, full-screen 3D scenes of the amenities, plot sizes and prices around a 3D villa, and an enquiry form with OTP.

It is live at https://www.goyalbluevalley.com and open to search engines. It is run by an authorised channel partner of Goyal & Co. and is not the developer's official website. The logo, photos and brochure images belong to their owners: keep their written permission on file.

Every push to `main` goes live within minutes.

## Change text or prices

1. Edit the source: `pages/*.html` and `pages/guides/*.html` for the inner pages, `index.html` for the home page and the price table, `config.js` for business details.
2. Run `node scripts/build.mjs`. It writes the inner pages, `sitemap.xml`, `llms.txt` and the marked parts of `index.html`. Do not edit those by hand.
3. Run `node scripts/seo-verify.mjs`, then open a pull request.

You need Node 22 or newer. There are no packages to install.

Every Sunday an automated run improves the texts by itself: see [docs/SEO_AGENT_SETUP.md](docs/SEO_AGENT_SETUP.md), which also has the off switch.

## Run it

You need Python 3.

    python serve.py

Then open http://localhost:5173. To see it on your phone, run `python serve.py --phone` and open the address it prints. The phone and computer must be on the same Wi-Fi or hotspot, and anyone on that network can open it. The popup's OTP test mode works only on the computer.

Opening `index.html` directly shows the pages, but OTP and enquiries need the server.

## Set it up

- `config.js`: business name, phone, WhatsApp, email, RERA numbers and the Google Analytics ID.
- Enquiry popup: opens after 35 seconds, without a close button. Indian numbers get the code by SMS (2Factor), other countries by email (Brevo). Verified enquiries go to the Supabase project shared by the micro-sites, table `microsite_leads` with `job_id` = `blue-valley`. Codes use `otp_challenges`. Until the keys below are set, the popup offers WhatsApp instead.
- Enquiry form on the pages: saved in the same table by `api/enquiry.mjs`, without a code. `source` is `contact_form` and the message says that the number was not checked. If saving fails, the visitor can send the details on WhatsApp.
- On your computer the popup is in test mode: nothing is sent and the code is shown on screen.

Add these in Vercel, Project, Settings, Environment Variables, then redeploy. Never put them in a file here.

| Name | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Same as the other micro-sites |
| `TWOFACTOR_API_KEY` | 2Factor API key |
| `TWOFACTOR_TEMPLATE` | Optional: approved SMS template name. Leave it out to use 2Factor's own default |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | Brevo v3 API key and a verified sender |
| `OTP_SECRET` | Any long random text |
| `LEAD_NOTIFY_EMAIL` | Optional: where new leads are emailed |
| `OTP_DAILY_LIMIT` | Optional: most codes in 24 hours, 300 if empty |

Then open `/api/health` on the live site: `ready` is `true` when everything is set. It does not test the SMS or Brevo keys themselves, so send one real code to an Indian number and one to a foreign number.

- Test enquiries are saved in `private/leads.csv`. The `private` folder is ignored by git. Keep it that way.

## Change the 3D scenes

The sources are in `src3d/`; `scene3d.js` and `paint.js` are the built files.

    cd src3d
    npm install
    npm run build

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css`, `script.js` | Page, styles and general behaviour |
| `pages/`, `scripts/build.mjs` | Text of the inner pages, and the program that builds them |
| `pages.css`, `page.js` | Styles and behaviour of the inner pages |
| `enquire.js`, `analytics.js` | Enquiry form and contact links; Google Analytics |
| `docs/`, `.github/workflows/` | The weekly SEO run and the checks |
| `film.js` | Walkthrough film. YouTube is loaded only when someone presses play. The video and the seconds shown are set by `film` in `config.js` |
| `motion.js`, `assets/js/` | Scroll animation, made with GSAP and ScrollTrigger (GSAP standard licence, kept in `assets/js/`) |
| `popup.js` | Enquiry popup with OTP |
| `api/` | OTP and lead functions that run on Vercel |
| `src3d/plot.js` | The scroll story, the villa, its rooms and the features that fit each plot size |
| `src3d/map.js` | 3D route map |
| `assets/aerial.webp`, `assets/aerial-phone.webp` | Opening aerial picture |
| `assets/villa-phone.webp` | Still of the 3D villa, used in the popup |
| `src3d/paint.js`, `src3d/paint-worker.js` | Paints the brick, wood and lawn surfaces in the background. Built into `paint.js` |
| `src3d/tour.js`, `tour/` | Photo tour. `tour/` holds the depth of each picture; the pictures are in `assets/brochure/` |
| `vercel.json` | Keeps pictures in the visitor's browser for a day. Give a changed picture a new name |
| `assets/gallery/` | Smaller copies of the amenity pictures, for the gallery |
| `assets/day/` | Conceptual pictures (opening, "Slowing Down", visit). They do not show the project and are labelled so on the page; `-phone` are tall crops for phones |
| `serve.py` | Test server for your computer |
