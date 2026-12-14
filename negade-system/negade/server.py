import datetime as dt, hashlib, hmac, json, os, secrets, sqlite3
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.cookies import SimpleCookie

BASE = os.path.dirname(os.path.abspath(__file__))
DB = os.path.join(BASE, "negade.db")
SESSIONS = {}
KINDS = {"cash_sale","credit_sale","cash_buy","credit_buy","sample","rent","salary","other"}
MONTHS = "መስከረም ጥቅምት ኅዳር ታኅሣሥ ጥር የካቲት መጋቢት ሚያዝያ ግንቦት ሰኔ ሐምሌ ነሐሴ ጳጉሜን".split()

def db():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    return c

with db() as c:
    c.executescript("""create table if not exists users(id integer primary key, name text unique, salt blob, pw blob);
    create table if not exists tx(id integer primary key, uid int, date text, kind text, item text,
    qty real, price real, person text, phone text, paid int default 0);""")

def hashpw(pw, salt):
    return hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 200000)

def ethiopian(s):
    j = dt.date.fromisoformat(s).toordinal() + 1721425 - 1723856
    r = j % 1461
    n = r % 365 + 365 * (r // 1460)
    return 4 * (j // 1461) + r // 365 - r // 1460, n // 30 + 1, n % 30 + 1

def report(rows):
    """Replay records by date using weighted average cost."""
    stock, last_sale = {}, {}
    periods = {"day": {}, "month": {}, "year": {}}
    out = []
    buys_first = lambda r: (r["date"], 0 if r["kind"].endswith("buy") else 1, r["id"])
    for row in sorted(rows, key=buys_first):
        r = dict(row); k = r["kind"]; total = r["qty"] * r["price"]
        y, m, d = ethiopian(r["date"])
        r["ec"] = f"{d} {MONTHS[m-1]} {y}"
        keys = {"day": (r["date"], r["ec"]), "month": (f"{y}-{m:02}", f"{MONTHS[m-1]} {y}"), "year": (str(y), str(y))}
        s = stock.setdefault(r["item"], [0.0, 0.0]) if r["item"] else None
        cost = 0
        if k.endswith("buy"):
            s[0] += r["qty"]; s[1] += total
        elif k.endswith("sale") or k == "sample":
            if r["qty"] > s[0] + 1e-9:
                raise ValueError(f"{r['item']}፦ በ{r['ec']} ያለው ክምችት {s[0]:g} ብቻ ነው")
            cost = s[1] / s[0] * r["qty"]
            s[0] -= r["qty"]; s[1] -= cost
            if k != "sample": last_sale[r["item"]] = r["date"]
        r["total"] = cost if k == "sample" else total
        for p, (key, label) in keys.items():
            a = periods[p].setdefault(key, {"label": label, "sales": 0, "gross": 0, "expense": 0, "net": 0, "items": {}})
            if k.endswith("sale"):
                a["sales"] += total; a["gross"] += total - cost
                i = a["items"].setdefault(r["item"], {"qty": 0, "sales": 0, "profit": 0})
                i["qty"] += r["qty"]; i["sales"] += total; i["profit"] += total - cost
            elif k == "sample": a["expense"] += cost
            elif k in ("rent","salary","other"): a["expense"] += total
            a["net"] = a["gross"] - a["expense"]
        out.append(r)
    return out, stock, last_sale, {p: [v[k] for k in sorted(v, reverse=True)] for p, v in periods.items()}

def advice(rows, stock, last_sale):
    tips = []
    gross = sum(r["total"] for r in rows if r["kind"].endswith("sale"))
    profit = {}
    for i, (q, v) in stock.items():
        if q <= 5: tips.append(f"{i}፦ {q:g} ብቻ ቀርቷል። ተፈላጊ ከሆነ በጊዜ ይግዙ።")
        old = last_sale.get(i)
        if q > 0 and (not old or (dt.date.today() - dt.date.fromisoformat(old)).days > 30):
            tips.append(f"{i}፦ ባለፉት 30 ቀናት አልተሸጠም። ቅናሽ ያድርጉ ወይም ተጨማሪ አይግዙ።")
        if q > 0:
            sales = [r for r in rows if r["item"] == i and r["kind"].endswith("sale")]
            if sales and sales[-1]["price"] < v / q:
                tips.append(f"{i}፦ የመጨረሻ መሸጫ ዋጋ ከአማካይ መግዣ ({v/q:,.2f} ብር) በታች ነው። ዋጋ ያስተካክሉ።")
    due = sum(r["total"] for r in rows if r["kind"] == "credit_sale" and not r["paid"])
    owe = sum(r["total"] for r in rows if r["kind"] == "credit_buy" and not r["paid"])
    if due: tips.append(f"ያልተሰበሰበ ዱቤ {due:,.2f} ብር አለ። ደንበኞችን ያስታውሱ፤ አዲስ ዱቤ ይገድቡ።")
    if owe: tips.append(f"ያልተከፈለ የአቅራቢ ዕዳ {owe:,.2f} ብር አለ። የክፍያ እቅድ ያውጡ።")
    return tips, {"sales": gross, "due": due, "owe": owe, "stock": sum(v for _, v in stock.values())}

class H(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json", cookie=None):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        if cookie: self.send_header("Set-Cookie", cookie + "; HttpOnly; SameSite=Strict; Path=/")
        self.end_headers(); self.wfile.write(data)

    def sid(self):
        m = SimpleCookie(self.headers.get("Cookie", "")).get("sid")
        return m.value if m else None

    def do_GET(self):
        if self.path == "/":
            with open(os.path.join(BASE, "static", "index.html"), "rb") as f:
                return self.send(200, f.read(), "text/html")
        uid = SESSIONS.get(self.sid())
        if self.path != "/api/data" or not uid: return self.send(401, {"error": "ይግቡ"})
        with db() as c: rows = c.execute("select * from tx where uid=?", (uid,)).fetchall()
        rows, stock, last, periods = report(rows)
        tips, totals = advice(rows, stock, last)
        self.send(200, {"rows": rows[::-1], "stock": [{"item": i, "qty": q, "value": v} for i, (q, v) in stock.items()],
                        "periods": periods, "tips": tips, "totals": totals})

    def do_POST(self):
        try:
            if not self.headers.get("Content-Type", "").startswith("application/json"):
                raise ValueError("የተሳሳተ ጥያቄ")
            n = int(self.headers.get("Content-Length", 0))
            if n > 10000: raise ValueError("መረጃው በጣም ትልቅ ነው")
            b = json.loads(self.rfile.read(n) or "{}")
            if self.path in ("/api/login", "/api/register"): return self.auth(b)
            if self.path == "/api/logout":
                SESSIONS.pop(self.sid(), None); return self.send(200, {})
            uid = SESSIONS.get(self.sid())
            if not uid: return self.send(401, {"error": "ይግቡ"})
            c = db()
            try:
                with c:  # rolls back if the stock check fails
                    if self.path == "/api/tx": self.add(c, uid, b)
                    elif self.path == "/api/delete": c.execute("delete from tx where id=? and uid=?", (b["id"], uid))
                    elif self.path == "/api/paid": c.execute("update tx set paid=1 where id=? and uid=?", (b["id"], uid))
                    else: raise ValueError("አልተገኘም")
                    report(c.execute("select * from tx where uid=?", (uid,)).fetchall())
            finally: c.close()
            self.send(200, {})
        except (ValueError, KeyError, TypeError) as e:
            self.send(400, {"error": str(e)})

    def add(self, c, uid, b):
        k = b["kind"]; expense = k in ("rent","salary","other")
        dt.date.fromisoformat(b["date"])
        item = "" if expense else b.get("item", "").strip()
        qty = 1 if expense else float(b["qty"])
        price = 0 if k == "sample" else float(b["price"])
        if k not in KINDS or (not expense and not item) or not 0 < qty < 1e12 or not 0 <= price < 1e12:
            raise ValueError("ሁሉንም መረጃ በትክክል ይሙሉ")
        c.execute("insert into tx(uid,date,kind,item,qty,price,person,phone) values(?,?,?,?,?,?,?,?)",
                  (uid, b["date"], k, item, qty, price, b.get("person", ""), b.get("phone", "")))

    def auth(self, b):
        name, pw = b.get("name", "").strip(), b.get("password", "")
        if not name or len(pw) < 8: raise ValueError("ስም እና ቢያንስ 8 ፊደል የይለፍ ቃል ያስገቡ")
        with db() as c:
            if self.path == "/api/register":
                salt = os.urandom(16)
                try: c.execute("insert into users(name,salt,pw) values(?,?,?)", (name, salt, hashpw(pw, salt)))
                except sqlite3.IntegrityError: raise ValueError("ይህ ስም ተይዟል")
            u = c.execute("select * from users where name=?", (name,)).fetchone()
        if not u or not hmac.compare_digest(u["pw"], hashpw(pw, u["salt"])):
            raise ValueError("ስም ወይም የይለፍ ቃል ተሳስቷል")
        token = secrets.token_urlsafe(32); SESSIONS[token] = u["id"]
        self.send(200, {}, cookie="sid=" + token)

if __name__ == "__main__":
    print("http://localhost:8000 ይክፈቱ")
    ThreadingHTTPServer(("127.0.0.1", 8000), H).serve_forever()
