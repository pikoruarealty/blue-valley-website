# Run the website on this computer:  python serve.py   then open http://localhost:5173
#
# To see it on your phone too:  python serve.py --phone   (phone and computer on the same Wi-Fi or hotspot).
# Anyone on that network can then open it, so use this only on a network you trust.
#
# It also sends and checks the OTP for the enquiry popup and saves enquiries in private/leads.csv.
# To send real SMS, copy settings.example.json to private/settings.json and fill it in. Until then the
# site is in test mode: the code is shown on screen, and only in a browser on this same computer.
import csv, datetime, functools, gzip, hashlib, hmac, http.server, json, os, re, secrets, socket, sys, threading, time
import urllib.error, urllib.parse, urllib.request

FOLDER = os.path.dirname(os.path.abspath(__file__))
PRIVATE = os.environ.get("BV_PRIVATE") or os.path.join(FOLDER, "private")
PORT = int(os.environ.get("BV_PORT", 5173))
LIFE, RESEND, TRIES = int(os.environ.get("BV_OTP_LIFE", 300)), int(os.environ.get("BV_OTP_RESEND", 30)), 5
SIZES = {"Not sure yet"} | {f"{n:,} sq. yd." for n in range(600, 1801, 200)}
TYPES = {".html", ".css", ".js", ".webp", ".png", ".jpg", ".svg", ".ico", ".woff2"}
lock, codes, hits, zipped = threading.Lock(), {}, {}, {}


def settings():
    try:
        with open(os.path.join(PRIVATE, "settings.json"), encoding="utf-8-sig") as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def allowed(key, most, seconds):
    """Count one use of key; False when it was already used `most` times in the last `seconds`."""
    now = time.time()
    if len(hits) > 5000:
        for k in [k for k, v in hits.items() if not v or now - v[-1] > 86400]:
            del hits[k]
    recent = hits[key] = [t for t in hits.get(key, []) if now - t < seconds]
    if len(recent) >= most:
        return False
    recent.append(now)
    return True


def digest(ident, code):
    return hashlib.sha256(f"{ident}:{code}".encode()).hexdigest()


def send_sms(phone, code, sms):
    """MSG91. Not tested against a real account: send one to your own phone before going live."""
    query = urllib.parse.urlencode({"template_id": sms["template_id"], "mobile": "91" + phone, "otp": code})
    req = urllib.request.Request("https://control.msg91.com/api/v5/otp?" + query, data=b"{}", method="POST",
                                 headers={"authkey": sms["authkey"], "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=12) as r:
        if json.load(r).get("type") != "success":
            raise ValueError("SMS provider refused the message")


def save(row):
    os.makedirs(PRIVATE, exist_ok=True)
    path = os.path.join(PRIVATE, "leads.csv")
    cells = ["'" + c if c.startswith(("=", "+", "-", "@", "\t", "\r")) else c for c in row]  # so Excel never runs a visitor's text as a formula
    with lock:
        new = not os.path.exists(path)
        with open(path, "a", newline="", encoding="utf-8-sig" if new else "utf-8") as f:
            w = csv.writer(f)
            if new:
                w.writerow(["time", "source", "name", "mobile", "mobile verified by OTP", "plot size", "visit date", "consent"])
            w.writerow([datetime.datetime.now().isoformat(" ", "seconds")] + cells)


class Problem(Exception):
    def __init__(self, status, text, **more):
        self.status, self.body = status, {"ok": False, "error": text, **more}


def person(d):
    name = re.sub(r"\s+", " ", str(d.get("name", ""))).strip()
    phone = re.sub(r"\D", "", str(d.get("phone", "")))
    if len(phone) > 10:
        phone = re.sub(r"^(0091|91|0)", "", phone)
    size = str(d.get("plot_size", "Not sure yet"))
    if not 2 <= len(name) <= 80 or not any(c.isalpha() for c in name):
        raise Problem(400, "Please enter your name.", field="name")
    if not re.fullmatch(r"[6-9]\d{9}", phone):
        raise Problem(400, "Enter a 10-digit Indian mobile number.", field="phone")
    if size not in SIZES:
        raise Problem(400, "Please choose a plot size from the list.", field="plot_size")
    if d.get("consent") is not True:
        raise Problem(400, "Please tick the box so we may contact you.", field="consent")
    return name, phone, size


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        super().end_headers()

    # ---------- pages: only the website's own files are ever served ----------
    def send_head(self):
        path = os.path.realpath(self.translate_path(self.path))
        try:
            parts = os.path.relpath(path, os.path.realpath(FOLDER)).replace("\\", "/").split("/")
        except ValueError:
            parts = [".."]
        if parts == ["."]:
            parts, path = ["index.html"], os.path.join(FOLDER, "index.html")
        kind = os.path.splitext(path)[1].lower()
        if not (len(parts) == 1 or parts[0] in ("assets", "tour")) or kind not in TYPES or not os.path.isfile(path):
            self.send_error(404)
            return None
        if kind in (".html", ".css", ".js") and "gzip" in self.headers.get("Accept-Encoding", ""):
            stamp = os.stat(path).st_mtime_ns
            tag = f'"{stamp:x}"'
            if self.headers.get("If-None-Match") == tag:
                self.send_response(304)
                self.send_header("ETag", tag)
                self.end_headers()
                return None
            if zipped.get(path, (0,))[0] != stamp:
                with open(path, "rb") as f:
                    zipped[path] = stamp, gzip.compress(f.read(), 6)
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(path))
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
            self.send_header("ETag", tag)
            self.send_header("Content-Length", str(len(zipped[path][1])))
            self.end_headers()
            if self.command == "GET":
                self.wfile.write(zipped[path][1])
            return None
        return super().send_head()

    # ---------- OTP and enquiries ----------
    def answer(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def local(self):  # a browser on this same computer, not one reaching it through a proxy or tunnel
        host = self.headers.get("Host", "").rsplit(":", 1)[0]
        return self.client_address[0] in ("127.0.0.1", "::1") and host in ("localhost", "127.0.0.1") \
            and not any(h.lower().startswith(("x-forwarded", "forwarded", "cf-", "x-real")) for h in self.headers)

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= 4000:
                self.close_connection = True
                raise Problem(413, "That request could not be read.")
            raw = self.rfile.read(size)
            origin = self.headers.get("Origin")
            if origin and urllib.parse.urlsplit(origin).netloc != self.headers.get("Host"):
                raise Problem(403, "Please use the form on the website.")
            if self.headers.get_content_type() != "application/json":
                raise Problem(415, "That request could not be read.")
            try:
                d = json.loads(raw)
                assert isinstance(d, dict)
            except (ValueError, AssertionError):
                raise Problem(400, "That request could not be read.")
            job = {"/api/otp/send": self.otp_send, "/api/otp/verify": self.otp_verify, "/api/enquiry": self.enquiry}.get(self.path)
            if not job:
                raise Problem(404, "Not found.")
            self.answer(200, {"ok": True, **job(d)})
        except Problem as p:
            self.answer(p.status, p.body)
        except Exception as e:  # never send details to the visitor
            hint = " - an enquiry may not have been saved. Close leads.csv if it is open in Excel, and check free disk space." if isinstance(e, OSError) else ""
            print("Error:", type(e).__name__ + hint, flush=True)
            self.answer(500, {"ok": False, "error": "Something went wrong on our side. Please try again."})

    def otp_send(self, d):
        name, phone, size = person(d)
        sms = settings().get("sms") or {}
        real = bool(sms.get("authkey") and sms.get("template_id"))
        if not real and not self.local():
            raise Problem(503, "OTP by SMS is not set up yet, so nothing was sent.")
        now, ident, code = time.time(), secrets.token_urlsafe(18), f"{secrets.randbelow(10**6):06d}"
        with lock:
            for k in [k for k, v in codes.items() if v["end"] < now - 600]:
                del codes[k]
            wait = max((v["sent"] + RESEND - now for v in codes.values() if v["phone"] == phone), default=0)
            if wait > 0:
                raise Problem(429, f"Please wait {int(wait) + 1} seconds before asking for another code.", wait=int(wait) + 1)
            most = 5 if real else 100
            if not allowed("phone " + phone, most, 3600) or not allowed("ip " + self.client_address[0], most * 4, 3600) \
                    or not allowed("all", int(sms.get("daily_limit", 300)) if real else 1000, 86400):
                raise Problem(429, "Too many codes were requested. Please try again later.")
            for v in codes.values():  # an older code for this number stops working
                if v["phone"] == phone:
                    v["end"] = 0
            codes[ident] = {"phone": phone, "name": name, "size": size, "hash": digest(ident, code), "sent": now, "end": now + LIFE, "tries": 0}
        if real:
            try:
                send_sms(phone, code, sms)
            except (OSError, ValueError, KeyError):
                with lock:
                    codes.pop(ident, None)
                print("The SMS could not be sent. Check private/settings.json and your SMS account.", flush=True)
                raise Problem(502, "The SMS could not be sent. Please try again in a minute.")
        return {"id": ident, "wait": RESEND, "life": LIFE, **({} if real else {"test_code": code})}

    def otp_verify(self, d):
        ident, code = str(d.get("id", "")), str(d.get("code", ""))
        with lock:
            v = codes.get(ident)
            if not v or v["end"] < time.time():
                raise Problem(410, "This code has expired. Please ask for a new one.", again=True)
            v["tries"] += 1
            if not hmac.compare_digest(v["hash"], digest(ident, code)):
                left = TRIES - v["tries"]
                if left <= 0:
                    v["end"] = 0
                    raise Problem(410, "Too many wrong codes. Please ask for a new one.", again=True)
                raise Problem(400, f"That code is not right. {left} {'try' if left == 1 else 'tries'} left.")
            del codes[ident]
        try:
            save(["popup", v["name"], v["phone"], "yes", v["size"], "", "yes"])
        except OSError:  # disk full, or leads.csv open in Excel: let the visitor press Verify again
            with lock:
                codes[ident] = v
            raise
        return {}

    def enquiry(self, d):
        name, phone, size = person(d)
        date = str(d.get("visit_date") or "")
        if date and not re.fullmatch(r"\d{4}-\d\d-\d\d", date):
            raise Problem(400, "Please choose the visit date again.", field="visit_date")
        with lock:
            if not allowed("form " + self.client_address[0], 20, 3600):
                raise Problem(429, "Too many enquiries were sent. Please try again later.")
        save(["enquiry form", name, phone, "no", size, date, "yes"])
        return {}


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 drops requests when a page loads many images
    daemon_threads = True

    def handle_error(self, request, client_address):  # a visitor closing the page mid-download is normal
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


if __name__ == "__main__":
    ready = (settings().get("sms") or {}).get("authkey")
    print(f"Open http://localhost:{PORT}  (Ctrl+C to stop).", "OTP: real SMS." if ready else "OTP: test mode, code shown on this computer only.", flush=True)
    phone = "--phone" in sys.argv
    if phone:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:  # which of this computer's addresses the network uses; nothing is sent
            try:
                s.connect(("192.0.2.1", 9))
                print(f"On your phone: http://{s.getsockname()[0]}:{PORT}", flush=True)
            except OSError:
                print("No network found. Connect to Wi-Fi first.", flush=True)
    Server(("0.0.0.0" if phone else "127.0.0.1", PORT), functools.partial(Handler, directory=FOLDER)).serve_forever()
