"""Toolloop Web-App: FastAPI-Server.

Start lokal:  .venv/bin/uvicorn backend.main:app --reload --port 8000
Dann im Browser: http://localhost:8000

Der Server liefert das bestehende Frontend aus (index.html, css, js, img) und
eine JSON-API unter /api. Login ist ein Demo-Login: Das Frontend schickt die
gewählte Testperson im Header "X-Demo-User". Es gibt keine Passwörter.

Umgebungsvariablen (alle optional):
  DATABASE_URL     PostgreSQL-Verbindung; ohne Angabe SQLite unter data/toolloop.db
  ALLOW_RESET      "0" verbietet das Zurücksetzen der Testdaten (für öffentliche Demos)
  ALLOW_EXPORT     "0" sperrt /api/export (vollständiger Datenexport)
  DEMO_LOGIN       "0" schaltet die Testpersonen-Auswahl ab (nur echte Konten), Standard "1"
  DEMO_DATA        "0": beim ersten Start keine erfundenen Testdaten anlegen (MVP mit echten Nutzern)
  STATS_TOKEN      Schlüssel für /api/stats (Kennzahlen für die Auswertung); ohne Angabe nur, wenn ALLOW_EXPORT an ist
  PROTECTION_FEE   angezeigter Preis für den Schutz je Miete in Euro (Platzhalter, Standard 3)

MVP (Seminar 40Days2Biz, Branch mvp-seminar): echte Konten mit E-Mail und Passwort, Startseite,
Schutz-Wunsch bei der Buchung (wird nur gemessen, nicht verkauft) und Bezahlung von Hand bei der
Übergabe, die der Vermieter in der App bestätigt.
"""
import base64
import binascii
import hashlib
import hmac
import os
import random
import secrets
import re
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import delete, func, select, inspect, text
from sqlalchemy.orm import Session

from . import seed as seedmod
from .db import DATABASE_URL, IS_SQLITE, ROOT, UPLOAD_DIR, Base, SessionLocal, engine
from .models import AuthSession, Booking, Event, Favorite, Message, Read, Review, Tool, Upload, User

ALLOW_RESET = os.environ.get("ALLOW_RESET", "1") != "0"
ALLOW_EXPORT = os.environ.get("ALLOW_EXPORT", "1") != "0"
# Die Beispielfotos in img/werkzeuge sind Screenshots aus fremden Inseraten: öffentlich abschalten (DEMO_PHOTOS=0)
DEMO_PHOTOS = os.environ.get("DEMO_PHOTOS", "1") != "0"
DEMO_LOGIN = os.environ.get("DEMO_LOGIN", "1") != "0"
DEMO_DATA = os.environ.get("DEMO_DATA", "1") != "0"
STATS_TOKEN = os.environ.get("STATS_TOKEN", "")
# Platzhalter: Preis, der beim Schutz-Wunsch angezeigt wird. Den Schutz gibt es in der Testphase nicht,
# es wird nichts berechnet; gemessen wird, wer ihn zu diesem Preis wählen würde. Wert legt das Team fest.
PROTECTION_FEE = int(os.environ.get("PROTECTION_FEE", "3"))
PAY_METHODS = {"bar": "bar", "paypal": "per PayPal", "andere": "anders"}
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,100}\.[^@\s]{2,20}$")

FLOW = ["angefragt", "bestaetigt", "uebergabe", "laeuft", "rueckgabe", "abgeschlossen"]
ACTIVE = ["bestaetigt", "uebergabe", "laeuft", "rueckgabe"]
CLIENT_EVENTS = {"app_opened", "search", "search_no_result", "tool_viewed", "user_switched"}
# Ereignisse ohne Anmeldung (Startseite), nur Zählung
ANON_EVENTS = {"landing_viewed", "landing_cta", "signup_started", "legal_viewed"}
MONTHS = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."]
STATUS_TEXT = {
    "bestaetigt": "Anfrage bestätigt", "abgelehnt": "Anfrage abgelehnt", "storniert": "Anfrage zurückgezogen",
    "uebergabe": "Übergabe dokumentiert, bitte bestätigen", "laeuft": "Übergabe bestätigt, Miete läuft",
    "rueckgabe": "Rückgabe dokumentiert, bitte bestätigen", "abgeschlossen": "Rückgabe bestätigt, Miete abgeschlossen",
    "schaden": "Schaden gemeldet, Werkzeug gesperrt", "streitfall": "Streitfall eröffnet, Toolloop prüft Fotos und Chat",
    "schaden>abgeschlossen": "Schadensfall abgeschlossen",
}
# Platzhalter laut CLAUDE.md, vom Team noch festzulegen
LATE_FEE_FACTOR = 1.5
MAX_EXTENSION_DAYS = 14
ID_RE = re.compile(r"^[a-z][a-z0-9]{2,40}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

app = FastAPI(title="Toolloop", docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.middleware("http")
async def revalidate_frontend(request, call_next):
    """HTML, CSS und JS bei jedem Aufruf prüfen lassen, damit neue Versionen sofort ankommen."""
    response = await call_next(request)
    p = request.url.path
    if p == "/" or p.startswith(("/css/", "/js/")) or p == "/manifest.webmanifest":
        response.headers["Cache-Control"] = "no-cache"
    return response

# Änderungszähler: das Frontend fragt regelmäßig nach und lädt nur bei Änderungen neu
_rev = int(time.time() * 1000)


def bump():
    global _rev
    _rev = max(_rev + 1, int(time.time() * 1000))


# ---------------------------------------------------------------- Helfer

def now_iso() -> str:
    return seedmod.utc_iso(datetime.now(timezone.utc))


def today_iso() -> str:
    return date.today().isoformat()


def fmt(d: str) -> str:
    y, m, dd = (int(p) for p in d.split("-"))
    return f"{dd}. {MONTHS[m - 1]}"


def fail(msg: str, code: int = 400):
    raise HTTPException(status_code=code, detail=msg)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def hash_pw(pw: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 200_000)
    return f"pbkdf2$200000${salt.hex()}${h.hex()}"


def check_pw(pw: str, stored: Optional[str]) -> bool:
    try:
        _, rounds, salt, h = (stored or "").split("$")
        calc = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), int(rounds))
        return hmac.compare_digest(calc.hex(), h)
    except ValueError:
        return False


def current_user(db: Session = Depends(get_db), x_demo_user: Optional[str] = Header(default=None),
                 authorization: Optional[str] = Header(default=None)) -> User:
    """Echte Konten melden sich mit Token an. Testpersonen (ohne E-Mail) nur, wenn DEMO_LOGIN an ist."""
    user = None
    if authorization and authorization.startswith("Bearer "):
        s = db.get(AuthSession, token_hash(authorization[7:].strip()))
        user = db.get(User, s.user_id) if s else None
    elif DEMO_LOGIN and x_demo_user:
        user = db.get(User, x_demo_user)
        if user and user.email:
            user = None  # echte Konten nie über den Demo-Kopf
    if not user:
        fail("Bitte melde dich an.", 401)
    return user


def log(db: Session, user_id: Optional[str], type_: str, payload: Optional[dict] = None):
    db.add(Event(ts=now_iso(), user_id=user_id, type=type_, payload=payload or {}))


def new_id(prefix: str, wanted: Optional[str], model, db: Session) -> str:
    """Vom Frontend vorgeschlagene ID übernehmen (für sofortige Anzeige), sonst neu vergeben."""
    if wanted and ID_RE.match(wanted) and wanted.startswith(prefix) and not db.get(model, wanted):
        return wanted
    return prefix + uuid.uuid4().hex[:12]


def save_photos(db: Session, data_urls, max_count: int = 4) -> list:
    """Fotos als data-URL annehmen, prüfen und in der Datenbank ablegen. Gibt URLs zurück."""
    if not isinstance(data_urls, list):
        fail("Fotos fehlen.")
    urls = []
    for item in data_urls[:max_count]:
        if not isinstance(item, str):
            continue
        if item.startswith("img/werkzeuge/") or item.startswith("/uploads/"):
            urls.append(item)  # bereits gespeichertes Bild
            continue
        m = re.match(r"^data:image/(jpeg|png|webp);base64,(.+)$", item, re.S)
        if not m:
            fail("Nur JPG-, PNG- oder WebP-Fotos.")
        try:
            raw = base64.b64decode(m.group(2), validate=True)
        except (binascii.Error, ValueError):
            fail("Foto konnte nicht gelesen werden.")
        if len(raw) > 3 * 1024 * 1024:
            fail("Ein Foto ist größer als 3 MB.")
        uid = uuid.uuid4().hex
        db.add(Upload(id=uid, mime=f"image/{m.group(1)}", data=raw, created_at=now_iso()))
        urls.append(f"/uploads/{uid}")
    return urls


def is_late(b: Booking) -> bool:
    return b.status in ("laeuft", "uebergabe") and b.end < today_iso()


def blocked_days(db: Session, tool: Tool, exclude_booking: Optional[str] = None) -> dict:
    """Datum -> 'belegt' | 'puffer' (gleiche Regel wie im Frontend)."""
    out = {}
    buf = tool.buffer_days if tool.buffer_days is not None else 1

    def add(d: date, kind: str):
        k = d.isoformat()
        if out.get(k) != "belegt":
            out[k] = kind

    rows = db.scalars(select(Booking).where(Booking.tool_id == tool.id, Booking.status.in_(ACTIVE))).all()
    for b in rows:
        if b.id == exclude_booking:
            continue
        start = date.fromisoformat(b.start)
        end = date.fromisoformat(today_iso() if is_late(b) else b.end)
        d = start
        while d <= end:
            add(d, "belegt")
            d += timedelta(days=1)
        for i in range(1, buf + 1):
            add(end + timedelta(days=i), "puffer")
            add(start - timedelta(days=i), "puffer")
    return out


def range_free(blocked: dict, start: str, end: str) -> bool:
    d, e = date.fromisoformat(start), date.fromisoformat(end)
    while d <= e:
        if d.isoformat() in blocked:
            return False
        d += timedelta(days=1)
    return True


def system_message(db: Session, b: Booking, from_id: str, text: str):
    to_id = b.renter_id if from_id == b.owner_id else b.owner_id
    db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=b.tool_id, from_id=from_id, to_id=to_id,
                   text=f"{text}: {fmt(b.start)} – {fmt(b.end)}", ts=now_iso(), kind="system"))


def set_status(db: Session, b: Booking, me: User, status: str, extra: Optional[dict] = None):
    before = b.status
    b.status = status
    b.history = list(b.history or []) + [{"status": status, "at": now_iso(), "by": me.id}]
    text_ = STATUS_TEXT.get(f"{before}>{status}") or STATUS_TEXT.get(status)
    if text_:
        system_message(db, b, me.id, text_)
    payload = {"bookingId": b.id, "from": before, "to": status, "late": before == "laeuft" and b.end < today_iso()}
    payload.update(extra or {})
    log(db, me.id, "booking_status_changed", payload)


# ---------------------------------------------------------------- Ausgabe

def camel(row, fields):
    return {f[0]: getattr(row, f[1]) for f in fields}


USER_F = [("id", "id"), ("name", "name"), ("district", "district"), ("memberSince", "member_since")]
TOOL_F = [("id", "id"), ("ownerId", "owner_id"), ("title", "title"), ("category", "category"),
          ("condition", "condition"), ("pricePerDay", "price_per_day"), ("description", "description"),
          ("photos", "photos"), ("bufferDays", "buffer_days"), ("createdAt", "created_at"), ("locked", "locked")]
BOOKING_F = [("id", "id"), ("toolId", "tool_id"), ("renterId", "renter_id"), ("ownerId", "owner_id"),
             ("start", "start"), ("end", "end"), ("days", "days"), ("total", "total"), ("status", "status"),
             ("message", "message"), ("createdAt", "created_at"), ("handover", "handover"),
             ("returned", "returned"), ("history", "history"), ("damage", "damage"),
             ("protection", "protection"), ("protectionFee", "protection_fee"), ("paid", "paid")]
REVIEW_F = [("id", "id"), ("bookingId", "booking_id"), ("fromId", "from_id"), ("toId", "to_id"),
            ("toolId", "tool_id"), ("role", "role"), ("stars", "stars"), ("text", "text"), ("createdAt", "created_at")]
MESSAGE_F = [("id", "id"), ("toolId", "tool_id"), ("fromId", "from_id"), ("toId", "to_id"),
             ("text", "text"), ("ts", "ts"), ("kind", "kind")]


def snapshot(db: Session, me: User) -> dict:
    users = []
    for u in db.scalars(select(User)).all():
        d = camel(u, USER_F)
        # Lage nur grob (0,5-km-Raster), die eigene genau
        d["x"] = u.x if u.id == me.id else round(u.x * 2) / 2
        d["y"] = u.y if u.id == me.id else round(u.y * 2) / 2
        users.append(d)
    bookings = []
    for b in db.scalars(select(Booking)).all():
        if me.id in (b.renter_id, b.owner_id):
            d = camel(b, BOOKING_F)
            d = {k: v for k, v in d.items() if v is not None}
        else:
            # fremde Buchungen nur so weit, wie Kalender und Statistik sie brauchen
            d = {"id": b.id, "toolId": b.tool_id, "ownerId": b.owner_id, "renterId": "",
                 "start": b.start, "end": b.end, "days": b.days, "status": b.status}
        bookings.append(d)
    messages = [camel(m, MESSAGE_F) for m in db.scalars(
        select(Message).where((Message.from_id == me.id) | (Message.to_id == me.id)))]
    favorites = [{"userId": f.user_id, "toolId": f.tool_id, "ts": f.ts}
                 for f in db.scalars(select(Favorite).where(Favorite.user_id == me.id))]
    fav_counts = dict(db.execute(select(Favorite.tool_id, func.count()).group_by(Favorite.tool_id)).all())
    reads = {r.conv_key: r.ts for r in db.scalars(select(Read).where(Read.user_id == me.id))}
    return {
        "rev": _rev, "today": today_iso(), "currentUserId": me.id, "currentUserReal": bool(me.email),
        "users": users,
        "tools": [camel(t, TOOL_F) for t in db.scalars(select(Tool))],
        "bookings": bookings,
        "reviews": [camel(r, REVIEW_F) for r in db.scalars(select(Review))],
        "messages": messages, "favorites": favorites, "favCounts": fav_counts,
        "reads": {me.id: reads}, "events": [],
    }


# ---------------------------------------------------------------- Testdaten

def load_seed(db: Session):
    for model in (Event, Read, Favorite, Message, Review, Booking, Tool, User, Upload):
        db.execute(delete(model))
    data = seedmod.generate(date.today())
    for u in data["users"]:
        db.add(User(id=u["id"], name=u["name"], district=u["district"], x=u["x"], y=u["y"], member_since=u["memberSince"]))
    db.flush()
    for t in data["tools"]:
        db.add(Tool(id=t["id"], owner_id=t["ownerId"], title=t["title"], category=t["category"], condition=t["condition"],
                    price_per_day=t["pricePerDay"], description=t["description"], photos=[], buffer_days=t["bufferDays"],
                    created_at=t["createdAt"]))
    db.flush()
    for b in data["bookings"]:
        db.add(Booking(id=b["id"], tool_id=b["toolId"], renter_id=b["renterId"], owner_id=b["ownerId"], start=b["start"],
                       end=b["end"], days=b["days"], total=b["total"], status=b["status"], message=b["message"],
                       created_at=b["createdAt"], handover=b.get("handover"), returned=None, history=[]))
    db.flush()
    for r in data["reviews"]:
        db.add(Review(id=r["id"], booking_id=r["bookingId"], from_id=r["fromId"], to_id=r["toId"], tool_id=r["toolId"],
                      role=r["role"], stars=r["stars"], text=r["text"], created_at=r["createdAt"]))
    for m in data["messages"]:
        db.add(Message(id=m["id"], tool_id=m["toolId"], from_id=m["fromId"], to_id=m["toId"], text=m["text"],
                       ts=m["ts"], kind=m["kind"]))
    log(db, None, "seed_loaded", {"users": len(data["users"]), "tools": len(data["tools"]), "bookings": len(data["bookings"])})
    db.commit()
    bump()


def add_missing_columns():
    """Neue Spalten in einer bestehenden Datenbank ergänzen (einfacher Ersatz für Migrationen)."""
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name not in have:
                    conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN "{col.name}" {col.type.compile(engine.dialect)}'))


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    add_missing_columns()
    with SessionLocal() as db:
        if DEMO_DATA and not db.scalar(select(func.count()).select_from(User)):
            load_seed(db)


# ---------------------------------------------------------------- API

@app.get("/api/health")
def health():
    return {"ok": True, "db": "sqlite" if IS_SQLITE else "postgresql", "rev": _rev}


@app.get("/api/users")
def users(db: Session = Depends(get_db)):
    """Auswahl für den Demo-Login: nur Testpersonen, nur wenn DEMO_LOGIN an ist."""
    if not DEMO_LOGIN:
        return []
    q = select(User).where(User.email.is_(None)).order_by(func.length(User.id), User.id)
    return [{"id": u.id, "name": u.name, "district": u.district} for u in db.scalars(q)]


@app.get("/api/config")
def config():
    return {"demoLogin": DEMO_LOGIN, "protectionFee": PROTECTION_FEE,
            "districts": [d[0] for d in seedmod.DISTRICTS], "payMethods": PAY_METHODS}


def new_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token_hash=token_hash(token), user_id=user.id, created_at=now_iso()))
    return token


@app.post("/api/auth/register")
def register(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    name = " ".join(str(body.get("name") or "").split())[:40]
    email = str(body.get("email") or "").strip().lower()
    pw = str(body.get("password") or "")
    district = body.get("district")
    coords = {d[0]: (d[1], d[2]) for d in seedmod.DISTRICTS}
    if len(name) < 2:
        fail("Bitte gib einen Namen an, z. B. Vorname und ersten Buchstaben des Nachnamens.")
    if not EMAIL_RE.match(email):
        fail("Bitte gib eine gültige E-Mail-Adresse an.")
    if len(pw) < 8:
        fail("Das Passwort braucht mindestens 8 Zeichen.")
    if district not in coords:
        fail("Bitte wähle deinen Stadtteil.")
    if body.get("terms") is not True or body.get("adult") is not True:
        fail("Bitte bestätige die Nutzungsbedingungen, den Datenschutzhinweis und dass du volljährig bist.")
    if db.scalar(select(User).where(User.email == email)):
        fail("Zu dieser E-Mail gibt es schon ein Konto. Bitte melde dich an.", 409)
    x, y = coords[district]
    # Lage nur ungefähr: Stadtteil plus Zufall, keine Adresse
    u = User(id="u" + uuid.uuid4().hex[:12], name=name, district=district,
             x=round(x + random.uniform(-0.6, 0.6), 2), y=round(y + random.uniform(-0.6, 0.6), 2),
             member_since=today_iso(), email=email, pw_hash=hash_pw(pw), terms_at=now_iso())
    db.add(u)
    db.flush()
    token = new_session(db, u)
    log(db, u.id, "account_created", {"district": district, "intent": body.get("intent") if body.get("intent") in ("mieten", "vermieten") else None})
    db.commit()
    bump()
    return {"token": token, "userId": u.id}


@app.post("/api/auth/login")
def login(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    email = str(body.get("email") or "").strip().lower()
    u = db.scalar(select(User).where(User.email == email)) if email else None
    if not u or not check_pw(str(body.get("password") or ""), u.pw_hash):
        fail("E-Mail oder Passwort stimmt nicht.", 401)
    token = new_session(db, u)
    log(db, u.id, "logged_in", {})
    db.commit()
    return {"token": token, "userId": u.id}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    if authorization and authorization.startswith("Bearer "):
        db.execute(delete(AuthSession).where(AuthSession.token_hash == token_hash(authorization[7:].strip())))
        db.commit()
    return {"ok": True}


@app.post("/api/track")
def track(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    """Zählt Aufrufe der Startseite ohne Anmeldung (keine Personendaten)."""
    type_ = body.get("type")
    if type_ not in ANON_EVENTS:
        fail("Unbekanntes Ereignis.")
    payload = body.get("payload") if isinstance(body.get("payload"), dict) else {}
    payload = {k: str(v)[:40] for k, v in list(payload.items())[:4]}
    log(db, None, type_, payload)
    db.commit()
    return {"ok": True}


@app.get("/api/state")
def state(since: Optional[int] = None, db: Session = Depends(get_db), me: User = Depends(current_user)):
    if since is not None and since == _rev:
        return {"rev": _rev, "unchanged": True}
    return snapshot(db, me)


@app.post("/api/actions/{name}")
def action(name: str, body: dict = Body(default_factory=dict), db: Session = Depends(get_db),
           me: User = Depends(current_user)):
    handler = ACTIONS.get(name)
    if not handler:
        fail("Unbekannte Aktion.", 404)
    result = handler(db, me, body) or {}
    db.commit()
    if name not in ("log", "markRead"):  # betrifft nur die eigene Ansicht, andere müssen nicht neu laden
        bump()
    return {"ok": True, "rev": _rev, **result}


@app.get("/api/export")
def export(db: Session = Depends(get_db)):
    """Vollständiger Export aller Tabellen (Rohdaten für Pipeline und Dashboard)."""
    if not ALLOW_EXPORT:
        fail("Export ist auf diesem Server abgeschaltet.", 403)

    def rows(model, fields):
        return [camel(r, fields) for r in db.scalars(select(model))]

    tools = rows(Tool, TOOL_F)
    for t in tools:
        t["photos"] = len(t["photos"] or [])
    bookings = rows(Booking, BOOKING_F)
    for b in bookings:
        for k in ("handover", "returned"):
            if b.get(k):
                b[k] = {**b[k], "photos": len(b[k].get("photos", []))}
    return JSONResponse({
        "exportedAt": now_iso(),
        "note": "Testdaten aus dem Toolloop-Prototyp, keine echten Nutzerdaten.",
        "users": rows(User, USER_F + [("x", "x"), ("y", "y")]), "tools": tools, "bookings": bookings,
        "reviews": rows(Review, REVIEW_F), "messages": rows(Message, MESSAGE_F),
        "favorites": [{"userId": f.user_id, "toolId": f.tool_id, "ts": f.ts} for f in db.scalars(select(Favorite))],
        "events": [{"id": e.id, "ts": e.ts, "userId": e.user_id, "type": e.type, "payload": e.payload}
                   for e in db.scalars(select(Event).order_by(Event.id))],
    })


# ---------------------------------------------------------------- Aktionen

def _tool(db, tool_id) -> Tool:
    t = db.get(Tool, tool_id or "")
    if not t:
        fail("Werkzeug nicht gefunden.", 404)
    return t


def _booking(db, booking_id) -> Booking:
    b = db.get(Booking, booking_id or "")
    if not b:
        fail("Buchung nicht gefunden.", 404)
    return b


def a_toggle_fav(db, me, body):
    t = _tool(db, body.get("toolId"))
    fav = db.get(Favorite, (me.id, t.id))
    if fav:
        db.delete(fav)
    else:
        db.add(Favorite(user_id=me.id, tool_id=t.id, ts=now_iso()))
    log(db, me.id, "favorite_removed" if fav else "favorite_added", {"toolId": t.id})
    return {"favorite": not fav}


def a_send_message(db, me, body):
    t = _tool(db, body.get("toolId"))
    to = db.get(User, body.get("toId") or "")
    text = (body.get("text") or "").strip()
    if not to or to.id == me.id or t.owner_id not in (me.id, to.id):
        fail("Diese Unterhaltung gibt es nicht.")
    if not 1 <= len(text) <= 1000:
        fail("Nachricht ist leer oder zu lang.")
    db.add(Message(id=new_id("m", body.get("id"), Message, db), tool_id=t.id, from_id=me.id, to_id=to.id,
                   text=text, ts=now_iso(), kind="text"))
    log(db, me.id, "message_sent", {"toolId": t.id, "length": len(text)})


def a_mark_read(db, me, body):
    t = _tool(db, body.get("toolId"))
    other = body.get("otherId") or ""
    seeker = other if t.owner_id == me.id else me.id
    key = f"{t.id}:{seeker}"
    r = db.get(Read, (me.id, key))
    if r:
        r.ts = now_iso()
    else:
        db.add(Read(user_id=me.id, conv_key=key, ts=now_iso()))


def a_add_tool(db, me, body):
    title = (body.get("title") or "").strip()
    price = body.get("pricePerDay")
    if len(title) < 3 or len(title) > 60:
        fail("Gib einen Namen mit 3 bis 60 Zeichen ein.")
    if body.get("category") not in seedmod.CATEGORIES:
        fail("Wähle eine Kategorie.")
    if body.get("condition") not in seedmod.CONDITIONS:
        fail("Wähle einen Zustand.")
    if not isinstance(price, int) or not 1 <= price <= 500:
        fail("Gib einen Preis zwischen 1 und 500 € ein.")
    buf = body.get("bufferDays", 1)
    if buf not in (0, 1, 2, 3):
        fail("Puffer muss zwischen 0 und 3 Tagen liegen.")
    photos = save_photos(db, body.get("photos") or [])
    t = Tool(id=new_id("t", body.get("id"), Tool, db), owner_id=me.id, title=title, category=body["category"],
             condition=body["condition"], price_per_day=price, description=(body.get("description") or "")[:400],
             photos=photos, buffer_days=buf, created_at=today_iso())
    db.add(t)
    log(db, me.id, "tool_created", {"toolId": t.id, "category": t.category, "pricePerDay": price,
                                    "condition": t.condition, "photos": len(photos), "bufferDays": buf})
    return {"id": t.id}


def a_set_buffer(db, me, body):
    t = _tool(db, body.get("toolId"))
    days = body.get("days")
    if t.owner_id != me.id:
        fail("Nur die Vermieterin oder der Vermieter kann den Puffer ändern.", 403)
    if days not in (0, 1, 2, 3):
        fail("Puffer muss zwischen 0 und 3 Tagen liegen.")
    log(db, me.id, "tool_buffer_changed", {"toolId": t.id, "from": t.buffer_days, "to": days})
    t.buffer_days = days


def a_request_booking(db, me, body):
    t = _tool(db, body.get("toolId"))
    start, end = body.get("start") or "", body.get("end") or ""
    if t.owner_id == me.id:
        fail("Das eigene Werkzeug kann man nicht mieten.")
    if t.locked:
        fail("Das Werkzeug ist nach einer Schadensmeldung gesperrt.", 409)
    if not (DATE_RE.match(start) and DATE_RE.match(end)) or end < start:
        fail("Ungültiger Zeitraum.")
    if start < today_iso():
        fail("Der Zeitraum liegt in der Vergangenheit.")
    days = (date.fromisoformat(end) - date.fromisoformat(start)).days + 1
    if days > 30:
        fail("Höchstens 30 Tage am Stück.")
    if not range_free(blocked_days(db, t), start, end):
        fail("In diesem Zeitraum ist das Werkzeug schon vergeben.", 409)
    msg = (body.get("message") or "").strip()[:300]
    protection = body.get("protection") if body.get("protection") in ("mit", "ohne") else None
    b = Booking(id=new_id("b", body.get("id"), Booking, db), tool_id=t.id, renter_id=me.id, owner_id=t.owner_id,
                start=start, end=end, days=days, total=days * t.price_per_day, status="angefragt", message=msg,
                created_at=today_iso(), history=[{"status": "angefragt", "at": now_iso(), "by": me.id}],
                protection=protection, protection_fee=PROTECTION_FEE if protection else None)
    db.add(b)
    db.flush()
    db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=me.id, to_id=t.owner_id,
                   text=f"Mietanfrage: {fmt(start)} – {fmt(end)}, {days} {'Tag' if days == 1 else 'Tage'}, {b.total} €",
                   ts=now_iso(), kind="system"))
    if msg:
        db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=me.id, to_id=t.owner_id,
                       text=msg, ts=now_iso(), kind="text"))
    log(db, me.id, "booking_requested", {"bookingId": b.id, "toolId": t.id, "days": days, "total": b.total,
                                          "protection": protection, "protectionFee": b.protection_fee})
    return {"id": b.id}


# erlaubte Statuswechsel per Knopf: (von, nach) -> wer darf
TRANSITIONS = {
    ("angefragt", "bestaetigt"): "owner", ("angefragt", "abgelehnt"): "owner",
    ("angefragt", "storniert"): "renter",
    ("uebergabe", "laeuft"): "renter", ("rueckgabe", "abgeschlossen"): "owner",
    ("schaden", "abgeschlossen"): "owner", ("schaden", "streitfall"): "any",
}


def a_set_booking_status(db, me, body):
    b = _booking(db, body.get("id"))
    status = body.get("status")
    who = TRANSITIONS.get((b.status, status))
    if not who:
        fail(f"Dieser Schritt passt nicht zum Status „{b.status}“. Bitte neu laden.", 409)
    if me.id not in (b.owner_id, b.renter_id):
        fail("Nur Beteiligte.", 403)
    if (who == "owner" and me.id != b.owner_id) or (who == "renter" and me.id != b.renter_id):
        fail("Diesen Schritt macht die andere Seite.", 403)
    if status == "bestaetigt":
        t = db.get(Tool, b.tool_id)
        if t.locked:
            fail("Das Werkzeug ist gesperrt. Gib es erst wieder frei.", 409)
        if not range_free(blocked_days(db, t, exclude_booking=b.id), b.start, b.end):
            fail("Der Zeitraum ist inzwischen vergeben. Bitte die Anfrage ablehnen.", 409)
    set_status(db, b, me, status)


def a_document_handover(db, me, body):
    b = _booking(db, body.get("id"))
    kind = body.get("kind")
    if kind == "uebergabe":
        if b.status != "bestaetigt" or me.id != b.owner_id:
            fail("Die Übergabe dokumentiert der Vermieter nach der Bestätigung.", 409)
    elif kind == "rueckgabe":
        if b.status != "laeuft" or me.id != b.renter_id:
            fail("Die Rückgabe dokumentiert die Mieterin oder der Mieter während der Miete.", 409)
    else:
        fail("Unbekannter Schritt.")
    photos = save_photos(db, body.get("photos") or [])
    if not photos:
        fail("Ohne Foto geht es nicht: Die Fotos klären später, ob ein Schaden schon da war.")
    record = {"photos": photos, "note": (body.get("note") or "").strip()[:300], "by": me.id, "at": now_iso()}
    if kind == "uebergabe":
        b.handover = record
    else:
        b.returned = record
    log(db, me.id, "handover_documented", {"bookingId": b.id, "kind": kind, "photos": len(photos)})
    set_status(db, b, me, kind)


def refund_for(b: Booking, price: int) -> int:
    """Anteilige Erstattung bei Defekt ohne eigenes Verschulden: nicht genutzte Tage."""
    used = (date.fromisoformat(today_iso()) - date.fromisoformat(b.start)).days + 1
    return max(0, b.days - max(used, 0)) * price


def a_report_damage(db, me, body):
    """Mieter meldet Defekt während der Miete, Vermieter meldet Schaden bei der Rückgabe."""
    b = _booking(db, body.get("id"))
    t = db.get(Tool, b.tool_id)
    if me.id == b.renter_id and b.status in ("uebergabe", "laeuft"):
        role = "mieter"
    elif me.id == b.owner_id and b.status == "rueckgabe":
        role = "vermieter"
    else:
        fail("Schäden meldet der Mieter während der Miete oder der Vermieter bei der Rückgabe.", 409)
    note = (body.get("note") or "").strip()[:500]
    if len(note) < 5:
        fail("Beschreib kurz, was kaputt ist.")
    photos = save_photos(db, body.get("photos") or [])
    if not photos:
        fail("Bitte mindestens ein Foto vom Schaden.")
    amount = None
    if role == "vermieter":
        amount = body.get("amount")
        if not isinstance(amount, int) or not 1 <= amount <= 5000:
            fail("Bitte den Schaden in Euro beziffern (1 bis 5000).")
    refund = refund_for(b, t.price_per_day) if role == "mieter" else 0
    b.damage = {"by": me.id, "role": role, "photos": photos, "note": note, "amount": amount, "refund": refund, "at": now_iso()}
    t.locked = True
    # Folgemieter kostenlos stornieren und informieren
    follow = db.scalars(select(Booking).where(Booking.tool_id == t.id, Booking.id != b.id,
                                              Booking.status.in_(["angefragt", "bestaetigt"]))).all()
    for f in follow:
        f.status = "storniert"
        f.history = list(f.history or []) + [{"status": "storniert", "at": now_iso(), "by": t.owner_id, "reason": "werkzeug_gesperrt"}]
        db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=t.owner_id, to_id=f.renter_id,
                       text=f"Werkzeug nach Schaden gesperrt, deine Miete wurde kostenlos storniert: {fmt(f.start)} – {fmt(f.end)}",
                       ts=now_iso(), kind="system"))
    log(db, me.id, "damage_reported", {"bookingId": b.id, "toolId": t.id, "category": t.category, "role": role,
                                       "amount": amount, "refund": refund, "photos": len(photos),
                                       "cancelledFollowUps": [f.id for f in follow]})
    set_status(db, b, me, "schaden")


def a_unlock_tool(db, me, body):
    t = _tool(db, body.get("toolId"))
    if t.owner_id != me.id:
        fail("Nur der Vermieter kann das Werkzeug freigeben.", 403)
    if not t.locked:
        return
    t.locked = False
    log(db, me.id, "tool_unlocked", {"toolId": t.id})


def a_extend_booking(db, me, body):
    """Verlängern nur, wenn bis zum neuen Ende (plus Puffer) keine andere Miete im Weg ist."""
    b = _booking(db, body.get("id"))
    if me.id != b.renter_id or b.status not in ("uebergabe", "laeuft"):
        fail("Verlängern kann nur die Mieterin oder der Mieter während der Miete.", 409)
    new_end = body.get("end") or ""
    if not DATE_RE.match(new_end) or new_end <= b.end:
        fail("Das neue Ende muss nach dem bisherigen liegen.")
    if new_end < today_iso():
        fail("Das neue Ende liegt in der Vergangenheit.")
    added = (date.fromisoformat(new_end) - date.fromisoformat(b.end)).days
    if added > MAX_EXTENSION_DAYS:
        fail(f"Höchstens {MAX_EXTENSION_DAYS} Tage auf einmal verlängern.")
    t = db.get(Tool, b.tool_id)
    first = (date.fromisoformat(b.end) + timedelta(days=1)).isoformat()
    if not range_free(blocked_days(db, t, exclude_booking=b.id), first, new_end):
        fail("Danach ist das Werkzeug schon vergeben. Verlängern geht nur bis zur nächsten Miete.", 409)
    was_late, old_end = is_late(b), b.end
    b.end = new_end
    b.days += added
    b.total = b.days * t.price_per_day
    b.history = list(b.history or []) + [{"status": b.status, "at": now_iso(), "by": me.id, "extendedFrom": old_end, "extendedTo": new_end}]
    db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=me.id, to_id=b.owner_id,
                   text=f"Miete verlängert bis {fmt(new_end)}, jetzt {b.days} Tage, {b.total} €", ts=now_iso(), kind="system"))
    log(db, me.id, "booking_extended", {"bookingId": b.id, "toolId": t.id, "from": old_end, "to": new_end,
                                        "addedDays": added, "total": b.total, "wasLate": was_late})


def a_add_review(db, me, body):
    b = _booking(db, body.get("bookingId"))
    stars = body.get("stars")
    if me.id not in (b.renter_id, b.owner_id):
        fail("Nur Beteiligte können bewerten.", 403)
    if b.status != "abgeschlossen":
        fail("Bewerten geht erst nach der Rückgabe.", 409)
    if db.scalar(select(func.count()).select_from(Review).where(Review.booking_id == b.id, Review.from_id == me.id)):
        fail("Du hast diese Miete schon bewertet.", 409)
    if stars not in (1, 2, 3, 4, 5):
        fail("Bitte 1 bis 5 Sterne.")
    role = "mieter" if me.id == b.renter_id else "vermieter"
    r = Review(id=new_id("r", body.get("id"), Review, db), booking_id=b.id, from_id=me.id,
               to_id=b.owner_id if role == "mieter" else b.renter_id, tool_id=b.tool_id, role=role, stars=stars,
               text=(body.get("text") or "").strip()[:300], created_at=today_iso())
    db.add(r)
    log(db, me.id, "review_created", {"reviewId": r.id, "bookingId": b.id, "role": role, "stars": stars})


def a_log(db, me, body):
    type_ = body.get("type")
    if type_ not in CLIENT_EVENTS:
        fail("Unbekanntes Ereignis.")
    payload = body.get("payload") if isinstance(body.get("payload"), dict) else {}
    log(db, me.id, type_, payload)


def a_confirm_payment(db, me, body):
    """MVP: Der Vermieter bestätigt, dass er das Geld bei der Übergabe bekommen hat (bar, PayPal …)."""
    b = _booking(db, body.get("id"))
    if me.id != b.owner_id:
        fail("Den Eingang bestätigt der Vermieter.", 403)
    if b.status not in ACTIVE + ["abgeschlossen"]:
        fail("Bezahlt wird erst nach der Bestätigung.", 409)
    if b.paid:
        fail("Die Zahlung ist schon bestätigt.", 409)
    method = body.get("method") if body.get("method") in PAY_METHODS else None
    try:
        amount = int(body.get("amount"))
    except (TypeError, ValueError):
        amount = -1
    if not method or not 0 <= amount <= 10000:
        fail("Bitte Betrag und Zahlungsweg angeben.")
    b.paid = {"amount": amount, "method": method, "at": now_iso(), "by": me.id}
    system_message(db, b, me.id, f"Zahlung erhalten: {amount} € {PAY_METHODS[method]}")
    log(db, me.id, "payment_confirmed", {"bookingId": b.id, "amount": amount, "total": b.total,
                                         "method": method, "matchesTotal": amount == b.total})


def a_reset(db, me, body):
    if not ALLOW_RESET or not DEMO_DATA:
        fail("Zurücksetzen ist auf diesem Server abgeschaltet.", 403)
    if db.scalar(select(func.count()).select_from(User).where(User.email.is_not(None))):
        fail("Es gibt echte Konten. Zurücksetzen würde sie löschen und ist deshalb gesperrt.", 403)
    load_seed(db)


ACTIONS = {
    "toggleFav": a_toggle_fav, "sendMessage": a_send_message, "markRead": a_mark_read, "addTool": a_add_tool,
    "setBuffer": a_set_buffer, "requestBooking": a_request_booking, "setBookingStatus": a_set_booking_status,
    "documentHandover": a_document_handover, "addReview": a_add_review, "log": a_log, "reset": a_reset,
    "reportDamage": a_report_damage, "unlockTool": a_unlock_tool, "extendBooking": a_extend_booking,
    "confirmPayment": a_confirm_payment,
}


# ---------------------------------------------------------------- Kennzahlen (MVP-Auswertung)

@app.get("/api/stats")
def stats(token: str = Query(default=""), scope: str = Query(default="real"), db: Session = Depends(get_db)):
    """Zählungen für den Hypothesentest, ohne Personendaten. scope=real: nur echte Konten; scope=all: alle."""
    if STATS_TOKEN:
        if not hmac.compare_digest(token, STATS_TOKEN):
            fail("Falscher Schlüssel.", 403)
    elif not ALLOW_EXPORT:
        fail("Kennzahlen sind auf diesem Server abgeschaltet.", 403)
    real = scope != "all"
    uq = select(User)
    if real:
        uq = uq.where(User.email.is_not(None))
    ids = {u.id for u in db.scalars(uq)}
    tools = [t for t in db.scalars(select(Tool)) if t.owner_id in ids]
    bookings = [b for b in db.scalars(select(Booking)) if b.renter_id in ids]
    events = [e for e in db.scalars(select(Event)) if e.user_id in ids or e.user_id is None]
    ev = {}
    for e in events:
        ev[e.type] = ev.get(e.type, 0) + 1
    to = {}
    for e in events:
        if e.type == "booking_status_changed":
            k = e.payload.get("to")
            to[k] = to.get(k, 0) + 1
    no_hits = {}
    for e in events:
        if e.type == "search_no_result":
            q = str(e.payload.get("query") or e.payload.get("category") or "").strip().lower()[:40] or "(leer)"
            no_hits[q] = no_hits.get(q, 0) + 1
    status = {}
    for b in bookings:
        status[b.status] = status.get(b.status, 0) + 1
    paid = [b for b in bookings if b.paid]
    return {
        "scope": "nur echte Konten" if real else "alle, auch Testpersonen",
        "konten": len(ids), "inserate": len(tools),
        "funnel": {
            "startseite_aufrufe": ev.get("landing_viewed", 0), "startseite_klicks": ev.get("landing_cta", 0),
            "registrierung_begonnen": ev.get("signup_started", 0), "konten_angelegt": ev.get("account_created", 0),
            "suchen": ev.get("search", 0), "suchen_ohne_treffer": ev.get("search_no_result", 0),
            "inserate_angesehen": ev.get("tool_viewed", 0), "anfragen": ev.get("booking_requested", 0),
            "bestaetigt": to.get("bestaetigt", 0), "uebergabe_bestaetigt": to.get("laeuft", 0),
            "abgeschlossen": to.get("abgeschlossen", 0), "zahlung_bestaetigt": ev.get("payment_confirmed", 0),
            "bewertungen": ev.get("review_created", 0), "inserate_eingestellt": ev.get("tool_created", 0),
        },
        "schutz": {"mit": sum(1 for b in bookings if b.protection == "mit"),
                   "ohne": sum(1 for b in bookings if b.protection == "ohne"),
                   "angezeigter_preis_eur": PROTECTION_FEE},
        "zahlungen": {"anzahl": len(paid), "summe_eur": sum(b.paid["amount"] for b in paid),
                      "wie_vereinbart": sum(1 for b in paid if b.paid["amount"] == b.total),
                      "wege": {m: sum(1 for b in paid if b.paid["method"] == m) for m in PAY_METHODS}},
        "buchungen_nach_status": status,
        "suchen_ohne_treffer_top": sorted(no_hits.items(), key=lambda kv: -kv[1])[:10],
    }


# ---------------------------------------------------------------- Frontend ausliefern
# Nur die Ordner des Frontends, nie das ganze Projekt (Datenbank, Code, .venv bleiben privat).
for folder in ("css", "js", "icons") + (("img",) if DEMO_PHOTOS else ()):
    app.mount(f"/{folder}", StaticFiles(directory=ROOT / folder), name=folder)

UPLOAD_RE = re.compile(r"^[a-f0-9]{32}(\.(jpg|png|webp))?$")


@app.get("/uploads/{name}", include_in_schema=False)
def upload(name: str, db: Session = Depends(get_db)):
    if not UPLOAD_RE.match(name):
        raise HTTPException(404)
    row = db.get(Upload, name.split(".")[0])
    headers = {"Cache-Control": "public, max-age=31536000, immutable"}
    if row:
        return Response(content=row.data, media_type=row.mime, headers=headers)
    old = UPLOAD_DIR / name  # Fotos aus älteren lokalen Versionen
    if old.is_file():
        return FileResponse(old, headers=headers)
    raise HTTPException(404)


@app.get("/manifest.webmanifest", include_in_schema=False)
def manifest():
    return FileResponse(ROOT / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(ROOT / "index.html")
