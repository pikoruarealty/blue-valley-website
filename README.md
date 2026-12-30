# Blue Valley website

Website for the Blue Valley plotted development in Sanand, near Ahmedabad: an opening flight into the site where scrolling builds a house, a 3D route map, full-screen 3D scenes of the amenities, plot sizes and prices around a 3D villa, and an enquiry form with OTP.

This is a draft. It is set to `noindex` and says it is an independent site, not the official website of Goyal & Co. The logo, photos and brochure images belong to their owners: get written permission before making this repository or the site public.

## Run it

You need Python 3.

    python serve.py

Then open http://localhost:5173. To see it on your phone, run `python serve.py --phone` and open the address it prints. The phone and computer must be on the same Wi-Fi or hotspot, and anyone on that network can open it. The popup's OTP test mode works only on the computer.

Opening `index.html` directly shows the pages, but OTP and enquiries need the server.

## Set it up

- `config.js`: business name, phone, WhatsApp, email and RERA numbers.
- SMS: copy `settings.example.json` to `private/settings.json` and add the MSG91 key and template ID. Without them, the server runs in test mode and shows the code only on localhost. Sending through a real MSG91 account has not been tested.
- Enquiries are saved in `private/leads.csv`. The `private` folder is ignored by git. Keep it that way.

## Change the 3D scenes

The sources are in `src3d/`; `scene3d.js` and `paint.js` are the built files.

    cd src3d
    npm install
    npm run build

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css`, `script.js` | Page, styles and general behaviour |
| `film.js` | Walkthrough film. YouTube is loaded only when someone presses play. The video and the seconds shown are set by `film` in `config.js` |
| `motion.js`, `assets/js/` | Scroll animation, made with GSAP and ScrollTrigger (GSAP standard licence, kept in `assets/js/`) |
| `popup.js` | Enquiry popup with OTP. Opens at the prices, or after more than half the page |
| `src3d/plot.js` | The scroll story, the villa, its rooms and the features that fit each plot size |
| `src3d/map.js` | 3D route map |
| `assets/aerial.webp`, `assets/aerial-phone.webp` | Opening aerial picture |
| `assets/villa-phone.webp` | Still of the 3D villa, used in the popup |
| `src3d/paint.js`, `src3d/paint-worker.js` | Paints the brick, wood and lawn surfaces in the background. Built into `paint.js` |
| `src3d/tour.js`, `tour/` | Photo tour. `tour/` holds the depth of each picture; the pictures are in `assets/brochure/` |
| `vercel.json` | Keeps pictures in the visitor's browser for a day. Give a changed picture a new name |
| `assets/gallery/` | Smaller copies of the amenity pictures, for the gallery |
| `assets/day/` | Conceptual pictures (opening, "Slowing Down", visit). They do not show the project and are labelled so on the page; `-phone` are tall crops for phones |
| `serve.py` | Web server, OTP and enquiries |
