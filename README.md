# Blue Valley website

Website for the Blue Valley plotted development in Sanand, near Ahmedabad: animated route map, photo tour, plot sizes and prices with a 3D villa, and an enquiry form with OTP.

This is a draft. It is set to `noindex` and says it is an independent site, not the official website of Goyal & Co. The logo, photos and brochure images belong to their owners: get written permission before making this repository or the site public.

## Run it

You need Python 3.

    python serve.py

Then open http://localhost:5173. Opening `index.html` directly shows the pages, but OTP and enquiries need the server.

## Set it up

- `config.js`: business name, phone, WhatsApp, email and RERA numbers.
- SMS: copy `settings.example.json` to `private/settings.json` and add the MSG91 key and template ID. Without them, the server runs in test mode and shows the code only on localhost. Sending through a real MSG91 account has not been tested.
- Enquiries are saved in `private/leads.csv`. The `private` folder is ignored by git. Keep it that way.

## Change the 3D scenes

The sources are in `src3d/`; `scene3d.js` is the built file.

    cd src3d
    npm install
    npm run build

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css`, `script.js` | Page, styles and general behaviour |
| `popup.js` | Enquiry popup with OTP |
| `drive.js` | Animated route map |
| `src3d/plot.js` | Villa, rooms and the features that fit each plot size |
| `src3d/tour.js`, `tour/` | Photo tour |
| `serve.py` | Web server, OTP and enquiries |
