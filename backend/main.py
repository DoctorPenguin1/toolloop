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
  APP_URL          öffentliche Adresse für Links in Mails, z. B. https://toolloop-xyz.onrender.com
  ADMIN_TOKEN      Schlüssel für den Entwicklerbereich /admin; ohne Angabe nur lokal (wenn ALLOW_EXPORT an ist)
  BREVO_API_KEY, MAIL_FROM, SMTP_*   Mailversand, siehe backend/mailer.py

MVP (Seminar 40Days2Biz, Branch mvp-seminar): echte Konten mit E-Mail und Passwort, Startseite,
Schutz-Wunsch bei der Buchung (wird nur gemessen, nicht verkauft) und Bezahlung von Hand bei der
Übergabe, die der Vermieter in der App bestätigt.
"""
import base64
import binascii
import hashlib
import hmac
import math
import os
import random
import secrets
import re
import time
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import Body, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import delete, func, or_, select, inspect, text
from sqlalchemy.orm import Session, aliased

from . import mailer
from . import seed as seedmod
from .db import DATABASE_URL, IS_SQLITE, ROOT, UPLOAD_DIR, Base, SessionLocal, engine
from .models import AuthSession, Booking, Event, Favorite, Mail, Message, Read, Review, Tool, Upload, User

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
CLIENT_EVENTS = {"app_opened", "search", "search_no_result", "tool_viewed", "user_switched", "help_viewed"}
# Ereignisse ohne Anmeldung (Startseite), nur Zählung
ANON_EVENTS = {"landing_viewed", "landing_cta", "signup_started", "legal_viewed", "help_viewed"}
MONTHS = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."]
STATUS_TEXT = {
    "bestaetigt": "Anfrage bestätigt", "abgelehnt": "Anfrage abgelehnt", "storniert": "Anfrage zurückgezogen",
    "uebergabe": "Übergabe dokumentiert, bitte bestätigen", "laeuft": "Übergabe bestätigt, Miete läuft",
    "rueckgabe": "Rückgabe dokumentiert, bitte bestätigen", "abgeschlossen": "Rückgabe bestätigt, Miete abgeschlossen",
    "schaden": "Schaden gemeldet, Werkzeug gesperrt", "streitfall": "Streitfall eröffnet, Toolloop prüft Fotos und Chat",
    "schaden>abgeschlossen": "Schadensfall abgeschlossen",
    "verlust": "Verlust gemeldet, Werkzeug gesperrt", "verlust>abgeschlossen": "Verlustfall abgeschlossen",
}
# Platzhalter laut CLAUDE.md, vom Team noch festzulegen
LATE_FEE_FACTOR = 1.5
MAX_EXTENSION_DAYS = 14
ID_RE = re.compile(r"^[a-z][a-z0-9]{2,40}$")
APP_URL = os.environ.get("APP_URL", "").rstrip("/")
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "")
CONTRACT_VERSION = "V1 (15.12.2026)"
DEPOSIT_MAX = 2000
VERIFY_HOURS = 48
RESET_HOURS = 2
CASE_STATUS = ["schaden", "streitfall", "verlust"]
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

app = FastAPI(title="Toolloop", docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.middleware("http")
async def revalidate_frontend(request, call_next):
    """HTML, CSS und JS bei jedem Aufruf prüfen lassen, damit neue Versionen sofort ankommen."""
    global _base_url
    _base_url = str(request.base_url).rstrip("/")
    response = await call_next(request)
    p = request.url.path
    if p == "/" or p.startswith(("/css/", "/js/")) or p == "/manifest.webmanifest":
        response.headers["Cache-Control"] = "no-cache"
    return response

def frontend_version() -> str:
    """Stand von Seite, Skripten und Gestaltung. Ändert er sich, bietet die offene App „Neu laden“ an,
    damit niemand mit einer veralteten Seite gegen den neuen Server arbeitet."""
    files = [ROOT / "index.html", *(ROOT / "js").glob("*.js"), *(ROOT / "css").glob("*.css")]
    return format(int(max(f.stat().st_mtime for f in files if f.exists())), "x")


# Änderungszähler: das Frontend fragt regelmäßig nach und lädt nur bei Änderungen neu
_rev = int(time.time() * 1000)
_base_url = "http://localhost:8000"  # Ersatz für APP_URL: Adresse des letzten Aufrufs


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
    if user.blocked:
        fail("Dein Konto ist gesperrt. Bitte wende dich an das Toolloop-Team (Kontakt im Impressum).", 401)
    return user


def verify_required() -> bool:
    """Bestätigung der E-Mail nur verlangen, wenn Mails wirklich verschickt werden (M3).
    Ohne Mailversand (Modus "simuliert") könnte niemand den Link bekommen; dann gilt die Pflicht nicht.
    Sobald Brevo oder SMTP eingerichtet ist, müssen auch ältere unbestätigte Konten bestätigen."""
    return mailer.mode() != "simuliert"


def require_verified(me: User):
    """Echte Konten dürfen erst nach der Bestätigung der E-Mail anfragen, einstellen und schreiben (M3)."""
    if me.email and not me.email_verified_at and verify_required():
        fail("Bitte bestätige zuerst deine E-Mail-Adresse. Den Link haben wir dir geschickt.", 403)


def link(path: str) -> str:
    return (APP_URL or _base_url) + "/" + path


def send_mail(db: Session, to_user: User, kind: str, subject: str, text_: str,
              path: Optional[str] = None, button: Optional[str] = None, to_addr: Optional[str] = None) -> str:
    return mailer.send(db, Mail, now_iso(), to_addr or to_user.email, kind, subject, text_,
                       link(path) if path else None, button, to_user.id)


def notify(db: Session, to_user: User, kind: str, subject: str, text_: str, path: str = "#buchungen-mieten"):
    """Benachrichtigung per Mail, nur an echte, bestätigte Konten."""
    if to_user and to_user.email and to_user.email_verified_at and not to_user.blocked:
        send_mail(db, to_user, kind, subject, f"Hallo {to_user.name},\n\n{text_}", path, "In Toolloop ansehen")


def hours_from_now(h: int) -> str:
    return seedmod.utc_iso(datetime.now(timezone.utc) + timedelta(hours=h))


def deposit_default(price: int) -> int:
    """Platzhalter für Testdaten: fünffacher Tagespreis, auf 10 € gerundet (vom Team festzulegen)."""
    return max(10, int(round(price * 5 / 10.0)) * 10)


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
    for k in tool.blocked_dates or []:  # vom Vermieter gesperrt (B4)
        if out.get(k) != "belegt":
            out[k] = "gesperrt"
    return out


def check_bookable(t: Tool):
    """Gelöscht, Beispiel oder pausiert: keine Anfrage (V6, D6, B4)."""
    if t.deleted_at:
        fail("Dieses Inserat gibt es nicht mehr.", 409)
    if t.example:
        fail("Das ist ein Beispiel-Inserat des Toolloop-Teams und nicht mietbar.", 409)
    if t.paused:
        fail("Das Werkzeug ist gerade nicht verfügbar.", 409)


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


USER_F = [("id", "id"), ("name", "name"), ("district", "district"), ("memberSince", "member_since"),
          ("locSource", "loc_source")]
TOOL_F = [("id", "id"), ("ownerId", "owner_id"), ("title", "title"), ("category", "category"),
          ("condition", "condition"), ("pricePerDay", "price_per_day"), ("description", "description"),
          ("photos", "photos"), ("bufferDays", "buffer_days"), ("createdAt", "created_at"), ("locked", "locked"),
          ("deposit", "deposit"), ("paused", "paused"), ("blockedDates", "blocked_dates"),
          ("deletedAt", "deleted_at"), ("example", "example")]
BOOKING_F = [("id", "id"), ("toolId", "tool_id"), ("renterId", "renter_id"), ("ownerId", "owner_id"),
             ("start", "start"), ("end", "end"), ("days", "days"), ("total", "total"), ("status", "status"),
             ("message", "message"), ("createdAt", "created_at"), ("handover", "handover"),
             ("returned", "returned"), ("history", "history"), ("damage", "damage"),
             ("protection", "protection"), ("protectionFee", "protection_fee"), ("paid", "paid"),
             ("deposit", "deposit"), ("depositState", "deposit_state"), ("loss", "loss"), ("admin", "admin")]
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
            if b.contract:  # Vertragstext nur über /api/contract, hier nur der Stand der Zustimmung
                c = b.contract
                d["contract"] = {"version": c.get("version"), "owner": c.get("owner"), "renter": c.get("renter"),
                                 "addenda": len(c.get("addenda") or [])}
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
        "account": {"email": me.email, "fullName": me.full_name, "verified": bool(me.email_verified_at or not me.email or not verify_required()),
                    "emailConfirmed": bool(me.email_verified_at),
                    "verifySentAt": me.verify_sent_at, "mailMode": mailer.mode()},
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
                    created_at=t["createdAt"], deposit=deposit_default(t["pricePerDay"])))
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
        # Testdaten aus älteren Versionen: Kaution als Platzhalter nachtragen (nur Testpersonen)
        changed = False
        for t in db.scalars(select(Tool).where(Tool.deposit.is_(None))):
            owner = db.get(User, t.owner_id)
            if owner and not owner.email:
                t.deposit = deposit_default(t.price_per_day)
                changed = True
        if changed:
            db.commit()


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
    return {"appVersion": frontend_version(), "demoLogin": DEMO_LOGIN, "protectionFee": PROTECTION_FEE, "depositMax": DEPOSIT_MAX,
            "lateFeeFactor": LATE_FEE_FACTOR, "contractVersion": CONTRACT_VERSION,
            "districts": [d[0] for d in seedmod.DISTRICTS], "payMethods": PAY_METHODS}


def new_session(db: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.add(AuthSession(token_hash=token_hash(token), user_id=user.id, created_at=now_iso()))
    return token


@app.post("/api/auth/register")
def register(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    name = " ".join(str(body.get("name") or "").split())[:40]
    if "fullName" not in body:
        fail("Die Seite ist nicht mehr aktuell. Bitte lade sie neu (Taste F5 oder Seite neu laden) und versuch es noch einmal.", 409)
    full_name = " ".join(str(body.get("fullName") or "").split())[:80]
    email = str(body.get("email") or "").strip().lower()
    pw = str(body.get("password") or "")
    district = body.get("district")
    coords = {d[0]: (d[1], d[2]) for d in seedmod.DISTRICTS}
    if len(name) < 2:
        fail("Bitte gib einen Namen an, z. B. Vorname und ersten Buchstaben des Nachnamens.")
    if len(full_name) < 5 or " " not in full_name:
        fail("Bitte gib deinen Vor- und Nachnamen an. Er steht nur im Mietvertrag.")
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
             member_since=today_iso(), email=email, pw_hash=hash_pw(pw), terms_at=now_iso(), full_name=full_name)
    db.add(u)
    db.flush()
    token = new_session(db, u)
    status = send_verify_mail(db, u)
    log(db, u.id, "account_created", {"district": district, "intent": body.get("intent") if body.get("intent") in ("mieten", "vermieten") else None})
    db.commit()
    bump()
    return {"token": token, "userId": u.id, "mail": status}


def send_verify_mail(db: Session, u: User) -> str:
    raw = secrets.token_hex(24)
    u.verify_hash = token_hash(raw)
    u.verify_sent_at = now_iso()
    return send_mail(db, u, "bestaetigung", "Bitte bestätige deine E-Mail für Toolloop",
                     f"Hallo {u.name},\n\nschön, dass du bei Toolloop mitmachst. Bitte bestätige deine E-Mail-Adresse. "
                     f"Erst dann kannst du Werkzeug anfragen, einstellen und Nachrichten schreiben.\n\n"
                     f"Der Link gilt {VERIFY_HOURS} Stunden. Hast du dich nicht registriert, ignoriere diese Mail einfach.",
                     f"#bestaetigen-{raw}", "E-Mail bestätigen")


@app.post("/api/auth/verify")
def verify(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    raw = str(body.get("token") or "")
    u = db.scalar(select(User).where(User.verify_hash == token_hash(raw))) if re.fullmatch(r"[a-f0-9]{48}", raw) else None
    if not u:
        fail("Dieser Link ist ungültig oder wurde schon benutzt. Melde dich an und fordere einen neuen an.", 404)
    if (u.verify_sent_at or "") < seedmod.utc_iso(datetime.now(timezone.utc) - timedelta(hours=VERIFY_HOURS)):
        fail("Dieser Link ist abgelaufen. Melde dich an und fordere einen neuen an.", 410)
    u.email_verified_at = now_iso()
    u.verify_hash = None
    log(db, u.id, "email_verified", {})
    db.commit()
    bump()
    return {"ok": True, "name": u.name}


@app.post("/api/auth/resend")
def resend(db: Session = Depends(get_db), me: User = Depends(current_user)):
    if not me.email or me.email_verified_at:
        return {"ok": True, "already": True}
    if me.verify_sent_at and me.verify_sent_at > seedmod.utc_iso(datetime.now(timezone.utc) - timedelta(seconds=60)):
        fail("Bitte warte eine Minute, bevor du den Link noch einmal anforderst.", 429)
    status = send_verify_mail(db, me)
    log(db, me.id, "verify_mail_resent", {"status": status})
    db.commit()
    return {"ok": True, "mail": status}


@app.post("/api/auth/forgot")
def forgot(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    """Antwortet immer gleich, damit niemand herausfinden kann, welche Adressen ein Konto haben."""
    email = str(body.get("email") or "").strip().lower()
    u = db.scalar(select(User).where(User.email == email)) if EMAIL_RE.match(email) else None
    if u and not u.blocked:
        raw = secrets.token_hex(24)
        u.reset_hash = token_hash(raw)
        u.reset_expires = hours_from_now(RESET_HOURS)
        send_mail(db, u, "passwort", "Neues Passwort für Toolloop",
                  f"Hallo {u.name},\n\ndu hast ein neues Passwort angefordert. Der Link gilt {RESET_HOURS} Stunden. "
                  f"Warst du das nicht, ignoriere diese Mail; dein Passwort bleibt dann unverändert.",
                  f"#passwort-{raw}", "Neues Passwort festlegen")
        log(db, u.id, "password_reset_requested", {})
    else:
        log(db, None, "password_reset_requested", {"known": False})
    db.commit()
    return {"ok": True}


@app.post("/api/auth/reset")
def reset_password(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    raw = str(body.get("token") or "")
    pw = str(body.get("password") or "")
    u = db.scalar(select(User).where(User.reset_hash == token_hash(raw))) if re.fullmatch(r"[a-f0-9]{48}", raw) else None
    if not u or (u.reset_expires or "") < now_iso():
        fail("Dieser Link ist ungültig oder abgelaufen. Fordere einen neuen an.", 410)
    if len(pw) < 8:
        fail("Das Passwort braucht mindestens 8 Zeichen.")
    u.pw_hash = hash_pw(pw)
    u.reset_hash = None
    u.reset_expires = None
    if not u.email_verified_at:
        u.email_verified_at = now_iso()  # der Link kam per Mail an, die Adresse ist damit bestätigt
    db.execute(delete(AuthSession).where(AuthSession.user_id == u.id))  # überall abmelden
    token = new_session(db, u)
    log(db, u.id, "password_reset", {})
    db.commit()
    bump()
    return {"token": token, "userId": u.id}


@app.post("/api/auth/login")
def login(body: dict = Body(default_factory=dict), db: Session = Depends(get_db)):
    email = str(body.get("email") or "").strip().lower()
    u = db.scalar(select(User).where(User.email == email)) if email else None
    if not u or not check_pw(str(body.get("password") or ""), u.pw_hash):
        fail("E-Mail oder Passwort stimmt nicht.", 401)
    if u.blocked:
        fail("Dein Konto ist gesperrt. Bitte wende dich an das Toolloop-Team (Kontakt im Impressum).", 403)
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
    require_verified(me)
    if not to or to.id == me.id or t.owner_id not in (me.id, to.id):
        fail("Diese Unterhaltung gibt es nicht.")
    if t.example:
        fail("Beispiel-Inserate gehören dem Toolloop-Team. Nachrichten dazu liest niemand.", 409)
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


def check_deposit(v) -> int:
    if v is None or v == "":
        return 0
    if not isinstance(v, int) or not 0 <= v <= DEPOSIT_MAX:
        fail(f"Die Kaution muss zwischen 0 und {DEPOSIT_MAX} € liegen.")
    return v


def a_add_tool(db, me, body):
    require_verified(me)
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
    deposit = check_deposit(body.get("deposit"))
    photos = save_photos(db, body.get("photos") or [])
    t = Tool(id=new_id("t", body.get("id"), Tool, db), owner_id=me.id, title=title, category=body["category"],
             condition=body["condition"], price_per_day=price, description=(body.get("description") or "")[:400],
             photos=photos, buffer_days=buf, created_at=today_iso(), deposit=deposit)
    db.add(t)
    log(db, me.id, "tool_created", {"toolId": t.id, "category": t.category, "pricePerDay": price,
                                    "condition": t.condition, "photos": len(photos), "bufferDays": buf, "deposit": deposit})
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


def a_set_deposit(db, me, body):
    t = _tool(db, body.get("toolId"))
    if t.owner_id != me.id:
        fail("Nur der Vermieter legt die Kaution fest.", 403)
    v = check_deposit(body.get("deposit"))
    log(db, me.id, "tool_deposit_changed", {"toolId": t.id, "from": t.deposit, "to": v})
    t.deposit = v


def _own_tool(db, me, body) -> Tool:
    t = _tool(db, body.get("toolId"))
    if t.owner_id != me.id:
        fail("Nur die Vermieterin oder der Vermieter kann das ändern.", 403)
    if t.deleted_at:
        fail("Dieses Inserat ist gelöscht.", 409)
    return t


def a_set_paused(db, me, body):
    """Inserat pausieren oder wieder anbieten (B4). Laufende Buchungen bleiben bestehen."""
    t = _own_tool(db, me, body)
    t.paused = bool(body.get("paused")) or None
    log(db, me.id, "tool_paused" if t.paused else "tool_resumed", {"toolId": t.id})


def a_set_blocked_dates(db, me, body):
    """Einzelne Tage sperren, z. B. Urlaub oder eigener Bedarf (B4). Nur heute und später, höchstens 366 Tage."""
    t = _own_tool(db, me, body)
    days = body.get("dates")
    if not isinstance(days, list) or len(days) > 366 or not all(isinstance(d, str) and DATE_RE.match(d) for d in days):
        fail("Ungültige Tage.")
    today = today_iso()
    days = sorted({d for d in days if d >= today})
    busy = {k for k, v in blocked_days(db, t).items() if v == "belegt"}
    clash = [d for d in days if d in busy and d not in (t.blocked_dates or [])]
    if clash:
        fail(f"Am {fmt(clash[0])} ist das Werkzeug schon vermietet. Bitte sag die Buchung ab, statt den Tag zu sperren.", 409)
    before = len(t.blocked_dates or [])
    t.blocked_dates = days or None
    log(db, me.id, "tool_dates_blocked", {"toolId": t.id, "from": before, "to": len(days)})


def a_delete_tool(db, me, body):
    """Inserat löschen (V6): nur ohne offene Anfrage oder Buchung. Es verschwindet aus der Suche;
    Buchungen, Verträge und Bewertungen bleiben für beide Seiten erhalten."""
    t = _own_tool(db, me, body)
    open_ = db.scalar(select(func.count()).select_from(Booking).where(
        Booking.tool_id == t.id, Booking.status.in_(["angefragt"] + ACTIVE + list(CASE_STATUS))))
    if open_:
        fail("Es gibt noch eine offene Anfrage oder Buchung. Schließ sie erst ab oder pausiere das Inserat.", 409)
    t.deleted_at = now_iso()
    t.paused = None
    db.execute(delete(Favorite).where(Favorite.tool_id == t.id))
    log(db, me.id, "tool_deleted", {"toolId": t.id, "category": t.category})


# Standort (L1): Bezugspunkt Stuttgart-Mitte (Schlossplatz); x/y in km wie bei den Stadtteilen
REF_LAT, REF_LON = 48.7784, 9.1800


def a_set_location(db, me, body):
    """Ungefährer Standort aus dem Browser. Gespeichert wird nur ein 0,5-km-Raster, keine Koordinaten."""
    lat, lon = body.get("lat"), body.get("lon")
    if not all(isinstance(v, (int, float)) for v in (lat, lon)) or not (-90 <= lat <= 90 and -180 <= lon <= 180):
        fail("Ungültiger Standort.")
    x = (lon - REF_LON) * 111.32 * math.cos(math.radians(REF_LAT))
    y = (lat - REF_LAT) * 110.574
    me.x, me.y = round(x * 2) / 2, round(y * 2) / 2
    me.loc_source = "gps"
    near = min(seedmod.DISTRICTS, key=lambda d: math.hypot(d[1] - me.x, d[2] - me.y))
    dist = math.hypot(near[1] - me.x, near[2] - me.y)
    if dist <= 4:
        me.district = near[0]
    far = math.hypot(me.x, me.y) > 30
    log(db, me.id, "location_set", {"district": me.district, "far": far})
    return {"district": me.district, "far": far}


def open_loss_as_renter(db, user_id: str) -> bool:
    return bool(db.scalar(select(func.count()).select_from(Booking).where(
        Booking.renter_id == user_id, Booking.status == "verlust")))


def a_request_booking(db, me, body):
    require_verified(me)
    t = _tool(db, body.get("toolId"))
    start, end = body.get("start") or "", body.get("end") or ""
    if t.owner_id == me.id:
        fail("Das eigene Werkzeug kann man nicht mieten.")
    if t.locked:
        fail("Das Werkzeug ist nach einer Schadensmeldung gesperrt.", 409)
    check_bookable(t)
    if open_loss_as_renter(db, me.id):
        fail("Solange ein Werkzeug bei dir als nicht zurückgegeben gemeldet ist, kannst du nichts Neues anfragen.", 403)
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
                protection=protection, protection_fee=PROTECTION_FEE if protection else None, deposit=t.deposit or 0)
    db.add(b)
    db.flush()
    db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=me.id, to_id=t.owner_id,
                   text=f"Mietanfrage: {fmt(start)} – {fmt(end)}, {days} {'Tag' if days == 1 else 'Tage'}, {b.total} €",
                   ts=now_iso(), kind="system"))
    if msg:
        db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=me.id, to_id=t.owner_id,
                       text=msg, ts=now_iso(), kind="text"))
    log(db, me.id, "booking_requested", {"bookingId": b.id, "toolId": t.id, "days": days, "total": b.total,
                                          "protection": protection, "protectionFee": b.protection_fee, "deposit": b.deposit})
    notify(db, db.get(User, t.owner_id), "anfrage", f"Neue Anfrage für {t.title}",
           f"{me.name} möchte „{t.title}“ vom {fmt(start)} bis {fmt(end)} mieten ({b.total} €). "
           f"Bitte bestätige oder lehne die Anfrage in Toolloop ab.", "#buchungen-vermieten")
    return {"id": b.id}


# erlaubte Statuswechsel per Knopf: (von, nach) -> wer darf
TRANSITIONS = {
    ("angefragt", "bestaetigt"): "owner", ("angefragt", "abgelehnt"): "owner",
    ("angefragt", "storniert"): "renter",
    ("uebergabe", "laeuft"): "renter", ("rueckgabe", "abgeschlossen"): "owner",
    ("schaden", "abgeschlossen"): "owner", ("schaden", "streitfall"): "any",
    ("verlust", "abgeschlossen"): "owner", ("verlust", "streitfall"): "renter",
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
        if body.get("contractAccepted") is not True:
            fail("Bitte stimme dem Mietvertrag zu.", 400)
        text_ = contract_text(db, b)
        b.contract = {"version": CONTRACT_VERSION, "text": text_, "hash": hashlib.sha256(text_.encode()).hexdigest(),
                      "owner": {"at": now_iso()}, "renter": None, "addenda": []}
        log(db, me.id, "contract_accepted", {"bookingId": b.id, "role": "vermieter"})
    if status == "laeuft":
        if body.get("contractAccepted") is not True:
            fail("Bitte stimme dem Mietvertrag zu.", 400)
        c = dict(b.contract or {})
        if not c.get("text"):  # ältere Buchung ohne Vertrag: Fassung von heute
            text_ = contract_text(db, b)
            c = {"version": CONTRACT_VERSION, "text": text_, "hash": hashlib.sha256(text_.encode()).hexdigest(),
                 "owner": None, "renter": None, "addenda": []}
        c["renter"] = {"at": now_iso(), "hash": c["hash"]}
        b.contract = c
        log(db, me.id, "contract_accepted", {"bookingId": b.id, "role": "mieter"})
    set_status(db, b, me, status)
    if status == "bestaetigt":
        t = db.get(Tool, b.tool_id)
        notify(db, db.get(User, b.renter_id), "bestaetigt", f"Zusage für {t.title}",
               f"{me.name} hat deine Anfrage für „{t.title}“ vom {fmt(b.start)} bis {fmt(b.end)} bestätigt. "
               f"Verabredet die Übergabe im Chat. Den Mietvertrag findest du bei der Buchung.", "#buchungen-mieten")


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
    follow = lock_and_cancel(db, t, b, "Schaden")
    log(db, me.id, "damage_reported", {"bookingId": b.id, "toolId": t.id, "category": t.category, "role": role,
                                       "amount": amount, "refund": refund, "photos": len(photos),
                                       "cancelledFollowUps": [f.id for f in follow]})
    set_status(db, b, me, "schaden")
    other = db.get(User, b.owner_id if role == "mieter" else b.renter_id)
    notify(db, other, "schaden", f"{'Defekt' if role == 'mieter' else 'Schaden'} gemeldet: {t.title}",
           f"{me.name} hat für „{t.title}“ {'einen Defekt' if role == 'mieter' else f'einen Schaden von {amount} €'} gemeldet: "
           f"„{note}“. Sieh dir die Fotos in Toolloop an. Bist du nicht einverstanden, kannst du widersprechen; "
           f"dann prüft das Toolloop-Team.", "#buchungen-" + ("vermieten" if role == "mieter" else "mieten"))


def lock_and_cancel(db, t: Tool, b: Booking, why: str) -> list:
    """Werkzeug sperren, Folgemieten kostenlos stornieren und die Folgemieter informieren."""
    t.locked = True
    follow = db.scalars(select(Booking).where(Booking.tool_id == t.id, Booking.id != b.id,
                                              Booking.status.in_(["angefragt", "bestaetigt"]))).all()
    for f in follow:
        f.status = "storniert"
        f.history = list(f.history or []) + [{"status": "storniert", "at": now_iso(), "by": t.owner_id, "reason": "werkzeug_gesperrt"}]
        db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=t.id, from_id=t.owner_id, to_id=f.renter_id,
                       text=f"Werkzeug nach {why} gesperrt, deine Miete wurde kostenlos storniert: {fmt(f.start)} – {fmt(f.end)}",
                       ts=now_iso(), kind="system"))
    return follow


LOSS_KINDS = {"gestohlen": "gestohlen", "verloren": "verloren", "nicht_zurueck": "nicht zurückgegeben"}


def a_report_loss(db, me, body):
    """S3: Mieter meldet Diebstahl oder Verlust; Vermieter meldet, dass das Werkzeug nicht zurückkommt."""
    b = _booking(db, body.get("id"))
    t = db.get(Tool, b.tool_id)
    kind = body.get("kind")
    if me.id == b.renter_id and b.status in ("uebergabe", "laeuft") and kind in ("gestohlen", "verloren"):
        role = "mieter"
    elif me.id == b.owner_id and b.status == "laeuft" and is_late(b) and kind == "nicht_zurueck":
        role = "vermieter"
    else:
        fail("Verlust oder Diebstahl meldet der Mieter während der Miete. Der Vermieter meldet eine Nichtrückgabe, "
             "wenn die Rückgabe überfällig ist.", 409)
    note = (body.get("note") or "").strip()[:500]
    if len(note) < 5:
        fail("Beschreib kurz, was passiert ist.")
    police = (body.get("policeRef") or "").strip()[:40]
    photos = save_photos(db, body.get("photos") or []) if body.get("photos") else []
    b.loss = {"by": me.id, "role": role, "kind": kind, "note": note, "policeRef": police or None,
              "photos": photos, "at": now_iso()}
    follow = lock_and_cancel(db, t, b, "Verlust")
    log(db, me.id, "loss_reported", {"bookingId": b.id, "toolId": t.id, "category": t.category, "role": role,
                                     "kind": kind, "police": bool(police), "daysLate": (date.fromisoformat(today_iso()) - date.fromisoformat(b.end)).days,
                                     "cancelledFollowUps": [f.id for f in follow]})
    set_status(db, b, me, "verlust")
    other = db.get(User, b.owner_id if role == "mieter" else b.renter_id)
    notify(db, other, "verlust", f"Werkzeug {LOSS_KINDS[kind]}: {t.title}",
           (f"{me.name} meldet, dass „{t.title}“ {LOSS_KINDS[kind]} ist: „{note}“. "
            + ("Bitte melde dich bei ihr oder ihm im Chat. " if role == "mieter" else
               "Bitte bring das Werkzeug sofort zurück oder melde dich im Chat. Bis der Fall geklärt ist, kannst du nichts Neues mieten. ")
            + "Das Toolloop-Team ist informiert."),
           "#buchungen-" + ("vermieten" if role == "mieter" else "mieten"))


def a_deposit(db, me, body):
    """S2: Kaution von Hand. step = erhalten | zurueck (Vermieter) | widerspruch (Mieter)."""
    b = _booking(db, body.get("id"))
    step = body.get("step")
    st = dict(b.deposit_state or {})
    if not b.deposit:
        fail("Für diese Miete ist keine Kaution vereinbart.", 409)
    if step == "erhalten":
        if me.id != b.owner_id or b.status not in ACTIVE or st.get("received"):
            fail("Den Erhalt der Kaution bestätigt der Vermieter einmal, nach der Zusage.", 409)
        st["received"] = {"at": now_iso(), "by": me.id}
        system_message(db, b, me.id, f"Kaution erhalten: {b.deposit} €")
    elif step == "zurueck":
        if me.id != b.owner_id or not st.get("received") or st.get("returned"):
            fail("Die Rückzahlung bestätigt der Vermieter einmal, nachdem er die Kaution erhalten hat.", 409)
        if b.status not in ("rueckgabe", "abgeschlossen", "schaden", "streitfall", "verlust"):
            fail("Die Kaution geht erst nach der Rückgabe zurück.", 409)
        kept = body.get("kept", 0)
        if not isinstance(kept, int) or not 0 <= kept <= b.deposit:
            fail(f"Einbehalten werden können 0 bis {b.deposit} €.")
        reason = (body.get("reason") or "").strip()[:300]
        if kept and len(reason) < 5:
            fail("Bitte nenn den Grund für den Einbehalt.")
        st["returned"] = {"at": now_iso(), "by": me.id, "kept": kept, "reason": reason or None}
        system_message(db, b, me.id, f"Kaution zurückgegeben: {b.deposit - kept} €" + (f", {kept} € einbehalten ({reason})" if kept else ""))
        if kept:
            t = db.get(Tool, b.tool_id)
            notify(db, db.get(User, b.renter_id), "kaution", f"Kaution teilweise einbehalten: {t.title}",
                   f"{me.name} hat von deiner Kaution {kept} € einbehalten. Grund: „{reason}“. "
                   f"Bist du nicht einverstanden, widersprich in Toolloop; dann prüft das Toolloop-Team.", "#buchungen-mieten")
    elif step == "widerspruch":
        r = st.get("returned") or {}
        if me.id != b.renter_id or not r.get("kept") or st.get("disputed"):
            fail("Widersprechen kann der Mieter einmal, wenn Kaution einbehalten wurde.", 409)
        note = (body.get("note") or "").strip()[:300]
        if len(note) < 5:
            fail("Bitte schreib kurz, warum du nicht einverstanden bist.")
        st["disputed"] = {"at": now_iso(), "by": me.id, "note": note}
        system_message(db, b, me.id, "Widerspruch gegen den Einbehalt der Kaution, Toolloop prüft")
    else:
        fail("Unbekannter Schritt.")
    b.deposit_state = st
    log(db, me.id, "deposit_" + step, {"bookingId": b.id, "deposit": b.deposit,
                                       "kept": (st.get("returned") or {}).get("kept") if step == "zurueck" else None})


def de_date(d: str) -> str:
    y, m, dd = d.split("-")
    return f"{dd}.{m}.{y}"


def contract_text(db, b: Booking) -> str:
    """Mietvertrag zwischen Mieter und Vermieter (E16). Entwurf für die Testphase, keine Rechtsberatung."""
    t, o, r = db.get(Tool, b.tool_id), db.get(User, b.owner_id), db.get(User, b.renter_id)
    party = lambda u: f"{u.full_name or u.name} (Toolloop-Konto „{u.name}“, {u.district})"
    dep = b.deposit if b.deposit is not None else (t.deposit or 0)
    price = round(b.total / b.days) if b.days else t.price_per_day
    deposit_text = (f"Der Mieter übergibt dem Vermieter bei der Übergabe eine Kaution von {dep} €. Der Vermieter zahlt sie "
                    f"bei ordnungsgemäßer Rückgabe vollständig zurück. Er darf sie nur einbehalten, soweit ein vom Mieter zu "
                    f"vertretender Schaden, ein Verlust oder eine Verspätung entstanden ist, und nennt dafür in der App den Grund."
                    if dep else "Eine Kaution ist nicht vereinbart.")
    factor = str(LATE_FEE_FACTOR).replace(".", ",")
    return "\n\n".join([
        "MIETVERTRAG ÜBER EINEN GEGENSTAND",
        f"Vermittelt über Toolloop · Fassung {CONTRACT_VERSION} · Buchung {b.id}\nEntwurf für die Testphase eines studentischen Projekts, keine Rechtsberatung.",
        f"1. Vertragsparteien\nVermieter: {party(o)}\nMieter: {party(r)}\nToolloop vermittelt den Kontakt und ist nicht Vertragspartei.",
        f"2. Mietgegenstand\n{t.title} (Kategorie {t.category}), Zustand laut Inserat: {t.condition}. Den Zustand bei Übergabe "
        f"und Rückgabe halten die Parteien mit Fotos in der App fest. Diese Fotos gehören zum Vertrag.",
        f"3. Mietzeit\nVom {de_date(b.start)} bis zum {de_date(b.end)} ({b.days} {'Tag' if b.days == 1 else 'Tage'}). Ort und Uhrzeit "
        f"der Übergabe und Rückgabe vereinbaren die Parteien im Chat. Verlängert wird nur über die App.",
        f"4. Miete und Zahlung\n{b.days} × {price} € = {b.total} €. Zahlbar bei der Übergabe direkt an den Vermieter, bar, per PayPal "
        f"oder anders. Toolloop zieht kein Geld ein und nimmt in der Testphase keine Gebühr.",
        f"5. Kaution\n{deposit_text}",
        "6. Pflichten des Mieters\nDer Mieter behandelt den Gegenstand sorgfältig und nach Bedienungsanleitung, gibt ihn nicht an "
        "Dritte weiter und bringt ihn pünktlich und sauber zurück. Defekte, Verlust oder Diebstahl meldet er sofort in der App; "
        "einen Diebstahl zeigt er außerdem bei der Polizei an.",
        "7. Pflichten des Vermieters\nDer Gegenstand gehört dem Vermieter, funktioniert und ist sicher. Eine vorhandene "
        "Bedienungsanleitung gibt er mit. Bekannte Mängel stehen im Inserat.",
        "8. Haftung\nDer Mieter haftet für Schäden, Verlust und Diebstahl während der Mietzeit, soweit er sie zu vertreten hat, "
        "höchstens bis zum Zeitwert des Gegenstands. Normale Abnutzung trägt der Vermieter. Ersatzansprüche des Vermieters "
        "wegen Veränderung oder Verschlechterung verjähren sechs Monate nach der Rückgabe (§ 548 BGB). In der Testphase "
        "besteht keine Versicherung über Toolloop.",
        f"9. Verspätete Rückgabe\nFür jeden Tag Verspätung schuldet der Mieter eine Entschädigung in Höhe des {factor}-fachen "
        f"Tagespreises (Wert vom Toolloop-Team noch festzulegen).",
        "10. Streit\nDie Parteien klären Streit zuerst im Chat. Auf Wunsch einer Partei sieht sich das Toolloop-Team Fotos, "
        "Chat und diesen Vertrag an und gibt eine Empfehlung. Sie ist nicht bindend.",
        "11. Zustandekommen\nDer Vertrag kommt zustande, wenn beide Parteien in der App zugestimmt haben. Toolloop speichert "
        "den Zeitpunkt jeder Zustimmung und eine Prüfsumme dieser Fassung.",
    ])


def contract_view(db, b: Booking) -> dict:
    c = b.contract or {}
    text_ = c.get("text") or contract_text(db, b)
    return {"bookingId": b.id, "version": c.get("version") or CONTRACT_VERSION, "text": text_,
            "hash": c.get("hash") or hashlib.sha256(text_.encode()).hexdigest(), "draft": not c.get("text"),
            "owner": c.get("owner"), "renter": c.get("renter"), "addenda": c.get("addenda") or []}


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
    if b.contract:
        c = dict(b.contract)
        c["addenda"] = list(c.get("addenda") or []) + [{"at": now_iso(), "by": me.id,
                                                        "text": f"Nachtrag: Mietzeit verlängert bis {de_date(new_end)}, jetzt {b.days} Tage, {b.total} €."}]
        b.contract = c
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
    "documentHandover": a_document_handover,
    "setPaused": a_set_paused, "setBlockedDates": a_set_blocked_dates, "deleteTool": a_delete_tool,
    "setLocation": a_set_location, "addReview": a_add_review, "log": a_log, "reset": a_reset,
    "reportDamage": a_report_damage, "unlockTool": a_unlock_tool, "extendBooking": a_extend_booking,
    "confirmPayment": a_confirm_payment, "setDeposit": a_set_deposit, "reportLoss": a_report_loss, "deposit": a_deposit,
}


@app.get("/api/contract/{booking_id}")
def contract(booking_id: str, db: Session = Depends(get_db), me: User = Depends(current_user)):
    b = _booking(db, booking_id)
    if me.id not in (b.owner_id, b.renter_id):
        fail("Den Vertrag sehen nur Mieter und Vermieter.", 403)
    return contract_view(db, b)


# ---------------------------------------------------------------- Kennzahlen (MVP-Auswertung)

@app.get("/api/stats")
def stats(token: str = Query(default=""), scope: str = Query(default="real"), db: Session = Depends(get_db)):
    """Zählungen für den Hypothesentest, ohne Personendaten. scope=real: nur echte Konten; scope=all: alle."""
    if STATS_TOKEN:
        if not hmac.compare_digest(token, STATS_TOKEN):
            fail("Falscher Schlüssel.", 403)
    elif not ALLOW_EXPORT:
        fail("Kennzahlen sind auf diesem Server abgeschaltet.", 403)
    return compute_stats(db, scope != "all")


def compute_stats(db: Session, real: bool) -> dict:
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
        "absicherung": {
            "kaution_vereinbart": sum(1 for b in bookings if b.deposit),
            "kaution_erhalten": sum(1 for b in bookings if (b.deposit_state or {}).get("received")),
            "kaution_einbehalten": sum(1 for b in bookings if ((b.deposit_state or {}).get("returned") or {}).get("kept")),
            "vertrag_beide_zugestimmt": sum(1 for b in bookings if b.contract and b.contract.get("owner") and b.contract.get("renter")),
            "schaeden": ev.get("damage_reported", 0), "verluste": ev.get("loss_reported", 0),
            "hilfe_aufrufe": ev.get("help_viewed", 0),
        },
        "konten_bestaetigt": sum(1 for u in db.scalars(uq) if u.email_verified_at),
    }


# ---------------------------------------------------------------- Entwicklerbereich (A7, E18)

def admin_auth(x_admin_token: Optional[str] = Header(default=None)):
    """Mit ADMIN_TOKEN nur mit Schlüssel; ohne ADMIN_TOKEN nur lokal (ALLOW_EXPORT an, z. B. auf dem eigenen Rechner)."""
    if ADMIN_TOKEN:
        if not x_admin_token or not hmac.compare_digest(x_admin_token, ADMIN_TOKEN):
            fail("Falscher Schlüssel für den Entwicklerbereich.", 403)
    elif not ALLOW_EXPORT:
        fail("Der Entwicklerbereich ist ohne ADMIN_TOKEN abgeschaltet.", 403)
    return True


def admin_user(u: User, db: Session) -> dict:
    return {"id": u.id, "name": u.name, "fullName": u.full_name, "email": u.email, "district": u.district,
            "memberSince": u.member_since, "real": bool(u.email), "verified": bool(u.email_verified_at),
            "blocked": bool(u.blocked), "blockedReason": u.blocked_reason,
            "tools": db.scalar(select(func.count()).select_from(Tool).where(Tool.owner_id == u.id)),
            "rentals": db.scalar(select(func.count()).select_from(Booking).where(Booking.renter_id == u.id)),
            "openLoss": open_loss_as_renter(db, u.id)}


def admin_booking(b: Booking, db: Session) -> dict:
    t, o, r = db.get(Tool, b.tool_id), db.get(User, b.owner_id), db.get(User, b.renter_id)
    d = {k: v for k, v in camel(b, BOOKING_F).items() if v is not None}
    d.update({"toolTitle": t.title, "ownerName": o.name, "renterName": r.name, "late": is_late(b),
              "contractState": {"owner": bool((b.contract or {}).get("owner")), "renter": bool((b.contract or {}).get("renter"))}})
    return d


def open_case(b: Booking) -> bool:
    st = b.deposit_state or {}
    return b.status in CASE_STATUS or (bool(st.get("disputed")) and not st.get("resolved"))


@app.get("/api/admin/overview")
def admin_overview(scope: str = Query(default="real"), db: Session = Depends(get_db), _=Depends(admin_auth)):
    bookings = db.scalars(select(Booking)).all()
    return {"stats": compute_stats(db, scope != "all"), "mailMode": mailer.mode(),
            "openCases": sum(1 for b in bookings if open_case(b)),
            "unverified": db.scalar(select(func.count()).select_from(User).where(User.email.is_not(None), User.email_verified_at.is_(None))),
            "mailErrors": db.scalar(select(func.count()).select_from(Mail).where(Mail.status == "fehler")),
            "examples": db.scalar(select(func.count()).select_from(Tool).where(Tool.example.is_(True))),
            "config": {"demoLogin": DEMO_LOGIN, "demoData": DEMO_DATA, "adminToken": bool(ADMIN_TOKEN),
                       "appUrl": APP_URL or None, "db": "sqlite" if IS_SQLITE else "postgresql"}}


# Listen im Entwicklerbereich: Suche, Filter mit Zählern und Seiten zu je 25 Einträgen,
# damit Nutzer, Buchungen und Mails auch bei vielen Einträgen überschaubar bleiben.
ADMIN_PAGE_SIZE = 25


def paged(items_or_query, db: Session, page: int, counts: dict, mapper):
    """Eine Seite aus einer Abfrage (oder einer fertigen Liste) mit Gesamtzahl und Zählern je Filter."""
    page = max(1, page)
    if isinstance(items_or_query, list):
        total = len(items_or_query)
        rows = items_or_query[(page - 1) * ADMIN_PAGE_SIZE: page * ADMIN_PAGE_SIZE]
    else:
        total = db.scalar(select(func.count()).select_from(items_or_query.subquery()))
        rows = db.scalars(items_or_query.offset((page - 1) * ADMIN_PAGE_SIZE).limit(ADMIN_PAGE_SIZE)).all()
    pages = max(1, -(-total // ADMIN_PAGE_SIZE))
    return {"items": [mapper(r) for r in rows], "total": total, "page": min(page, pages), "pages": pages,
            "size": ADMIN_PAGE_SIZE, "counts": counts}


def search_term(q: str) -> str:
    return "%" + q.strip().lower().replace("%", "").replace("_", "") + "%"


def user_where(f: str, loss_ids: set):
    real = User.email.is_not(None)
    blocked = User.blocked.is_(True)
    return {
        "echt": [real],
        "unbestaetigt": [real, User.email_verified_at.is_(None), or_(User.blocked.is_(None), User.blocked.is_(False))],
        "gesperrt": [blocked],
        "fall": [User.id.in_(loss_ids or {""})],
        "test": [User.email.is_(None)],
        "alle": [],
    }.get(f, [real])


# Beispiel-Inserate (D6, E20): je Stadtteil ein Konto "Beispiel" ohne E-Mail, zwei Inserate.
# Sichtbar mit Hinweis, nicht mietbar, nicht in den Kennzahlen (Konten ohne E-Mail zählen dort nicht).
EXAMPLE_PREFIX = "ux"
EXAMPLE_SET = [  # (Stadtteil-Index, Vorlagen-Index, Preis)
    (0, 0, 9), (0, 13, 3), (1, 1, 5), (1, 6, 6), (2, 9, 10), (2, 16, 12),
    (3, 12, 4), (3, 19, 7), (5, 3, 6), (5, 8, 5), (8, 10, 14), (4, 17, 14),
]


@app.post("/api/admin/examples")
def admin_examples(body: dict = Body(default_factory=dict), db: Session = Depends(get_db), _=Depends(admin_auth)):
    act = body.get("action")
    if act == "add":
        if db.scalar(select(func.count()).select_from(Tool).where(Tool.example.is_(True))):
            fail("Beispiel-Inserate gibt es schon.", 409)
        owners = {}
        for di, ti, price in EXAMPLE_SET:
            name, x, y = seedmod.DISTRICTS[di]
            if di not in owners:
                u = User(id=f"{EXAMPLE_PREFIX}{di:02d}{uuid.uuid4().hex[:6]}", name="Beispiel · Toolloop-Team",
                         district=name, x=x, y=y, member_since=today_iso())
                db.add(u)
                db.flush()  # Konto vor den Inseraten speichern (Fremdschlüssel)
                owners[di] = u
            title, ci, _range, desc = seedmod.TEMPLATES[ti]
            db.add(Tool(id="tx" + uuid.uuid4().hex[:10], owner_id=owners[di].id, title=title,
                        category=seedmod.CATEGORIES[ci], condition="Sehr gut", price_per_day=price,
                        description=desc + " (Beispiel-Inserat des Toolloop-Teams, nicht mietbar.)",
                        photos=[], buffer_days=1, created_at=today_iso(), example=True, deposit=0))
        log(db, None, "examples_added", {"tools": len(EXAMPLE_SET), "owners": len(owners)})
    elif act == "remove":
        tools = db.scalars(select(Tool).where(Tool.example.is_(True))).all()
        ids = [t.id for t in tools]
        owner_ids = {t.owner_id for t in tools}
        if ids:
            db.execute(delete(Favorite).where(Favorite.tool_id.in_(ids)))
            db.execute(delete(Message).where(Message.tool_id.in_(ids)))
            for t in tools:
                db.delete(t)
            db.flush()
            for uid in owner_ids:
                u = db.get(User, uid)
                if u and uid.startswith(EXAMPLE_PREFIX) and not u.email and not db.scalar(
                        select(func.count()).select_from(Tool).where(Tool.owner_id == uid)):
                    db.delete(u)
        log(db, None, "examples_removed", {"tools": len(ids)})
    else:
        fail("Unbekannte Aktion.")
    db.commit()
    bump()
    return {"examples": db.scalar(select(func.count()).select_from(Tool).where(Tool.example.is_(True)))}


@app.get("/api/admin/users")
def admin_users(q: str = Query(default=""), filter: str = Query(default="echt"), page: int = Query(default=1),
                db: Session = Depends(get_db), _=Depends(admin_auth)):
    base = select(User)
    if q.strip():
        p = search_term(q)
        base = base.where(or_(func.lower(User.name).like(p), func.lower(func.coalesce(User.full_name, "")).like(p),
                              func.lower(func.coalesce(User.email, "")).like(p), User.id == q.strip()))
    loss_ids = set(db.scalars(select(Booking.renter_id).where(Booking.status == "verlust")))
    counts = {f: db.scalar(select(func.count()).select_from(base.where(*user_where(f, loss_ids)).subquery()))
              for f in ("echt", "unbestaetigt", "gesperrt", "fall", "test", "alle")}
    query = base.where(*user_where(filter, loss_ids)).order_by(User.member_since.desc(), User.id.desc())
    return paged(query, db, page, counts, lambda u: admin_user(u, db))


@app.get("/api/admin/users/{user_id}")
def admin_user_detail(user_id: str, db: Session = Depends(get_db), _=Depends(admin_auth)):
    """Ein Konto mit seinen letzten Buchungen, Inseraten und Mails: alles zu einer Person an einer Stelle."""
    u = db.get(User, user_id) or fail("Konto nicht gefunden.", 404)
    bq = select(Booking).where(or_(Booking.renter_id == u.id, Booking.owner_id == u.id)).order_by(
        Booking.created_at.desc(), Booking.start.desc())
    bookings = db.scalars(bq.limit(10)).all()
    tools = db.scalars(select(Tool).where(Tool.owner_id == u.id).order_by(Tool.created_at.desc()).limit(10)).all()
    mails = db.scalars(select(Mail).where(Mail.user_id == u.id).order_by(Mail.created_at.desc()).limit(10)).all()
    return {"user": admin_user(u, db),
            "bookingsTotal": db.scalar(select(func.count()).select_from(bq.subquery())),
            "bookings": [dict(admin_booking(b, db), role="mieter" if b.renter_id == u.id else "vermieter") for b in bookings],
            "tools": [{"id": t.id, "title": t.title, "price": t.price_per_day, "deposit": t.deposit, "locked": bool(t.locked)} for t in tools],
            "mailsTotal": db.scalar(select(func.count()).select_from(Mail).where(Mail.user_id == u.id)),
            "mails": [mail_row(m) for m in mails]}


@app.post("/api/admin/users/{user_id}")
def admin_user_action(user_id: str, body: dict = Body(default_factory=dict), db: Session = Depends(get_db), _=Depends(admin_auth)):
    u = db.get(User, user_id) or fail("Konto nicht gefunden.", 404)
    act = body.get("action")
    if act == "block":
        u.blocked, u.blocked_reason = True, (body.get("reason") or "").strip()[:200] or "vom Team gesperrt"
        db.execute(delete(AuthSession).where(AuthSession.user_id == u.id))
    elif act == "unblock":
        u.blocked, u.blocked_reason = False, None
    elif act == "verify":
        u.email_verified_at = u.email_verified_at or now_iso()
        u.verify_hash = None
    elif act == "resend":
        if not u.email or u.email_verified_at:
            fail("Dieses Konto braucht keine Bestätigung.", 409)
        send_verify_mail(db, u)
    elif act == "delete":
        # Konto anonymisieren: Buchungen und Bewertungen bleiben für die Auswertung, Personendaten gehen
        u.name, u.full_name = "Gelöschtes Konto", None
        u.email = f"geloescht-{u.id}@invalid.local"
        u.pw_hash = u.verify_hash = u.reset_hash = None
        u.blocked, u.blocked_reason = True, "gelöscht"
        db.execute(delete(AuthSession).where(AuthSession.user_id == u.id))
        for t in db.scalars(select(Tool).where(Tool.owner_id == u.id)):
            t.locked = True
    else:
        fail("Unbekannte Aktion.")
    log(db, None, "admin_user_" + act, {"userId": u.id})
    db.commit()
    bump()
    return admin_user(u, db)


BOOKING_GROUPS = {
    "anfragen": ("angefragt",),
    "laufend": ("bestaetigt", "uebergabe", "laeuft", "rueckgabe"),
    "abgeschlossen": ("abgeschlossen",),
    "abgebrochen": ("abgelehnt", "storniert"),
}


def booking_in_group(b: Booking, group: str) -> bool:
    if group == "faelle":
        return open_case(b)
    if group == "verspaetet":
        return is_late(b)
    if group in BOOKING_GROUPS:
        return b.status in BOOKING_GROUPS[group]
    if group in STATUS_TEXT or group in CASE_STATUS:
        return b.status == group
    return True


@app.get("/api/admin/bookings")
def admin_bookings(q: str = Query(default=""), status: str = Query(default="laufend"), page: int = Query(default=1),
                   db: Session = Depends(get_db), _=Depends(admin_auth)):
    owner, renter = aliased(User), aliased(User)
    base = (select(Booking).join(Tool, Tool.id == Booking.tool_id)
            .join(owner, owner.id == Booking.owner_id).join(renter, renter.id == Booking.renter_id))
    if q.strip():
        p = search_term(q)
        base = base.where(or_(func.lower(Tool.title).like(p), func.lower(owner.name).like(p), func.lower(renter.name).like(p),
                              func.lower(func.coalesce(owner.email, "")).like(p), func.lower(func.coalesce(renter.email, "")).like(p),
                              Booking.id == q.strip()))
    # Fälle und Verspätungen hängen an JSON-Feldern und am Datum; bei der Größe des MVP reicht das Filtern in Python
    rows = db.scalars(base.order_by(Booking.created_at.desc(), Booking.start.desc(), Booking.id)).all()
    groups = ("anfragen", "laufend", "verspaetet", "faelle", "abgeschlossen", "abgebrochen", "alle")
    counts = {g: sum(1 for b in rows if booking_in_group(b, g)) for g in groups}
    hits = [b for b in rows if booking_in_group(b, status)]
    if status == "verspaetet":
        hits.sort(key=lambda b: b.end)
    return paged(hits, db, page, counts, lambda b: admin_booking(b, db))


@app.get("/api/admin/bookings/{booking_id}")
def admin_booking_detail(booking_id: str, db: Session = Depends(get_db), _=Depends(admin_auth)):
    b = _booking(db, booking_id)
    t = db.get(Tool, b.tool_id)
    msgs = db.scalars(select(Message).where(Message.tool_id == b.tool_id,
                                            ((Message.from_id == b.renter_id) & (Message.to_id == b.owner_id)) |
                                            ((Message.from_id == b.owner_id) & (Message.to_id == b.renter_id))).order_by(Message.ts)).all()
    return {"booking": admin_booking(b, db), "tool": camel(t, TOOL_F),
            "owner": admin_user(db.get(User, b.owner_id), db), "renter": admin_user(db.get(User, b.renter_id), db),
            "messages": [camel(m, MESSAGE_F) for m in msgs], "contract": contract_view(db, b)}


@app.post("/api/admin/bookings/{booking_id}")
def admin_decide(booking_id: str, body: dict = Body(default_factory=dict), db: Session = Depends(get_db), _=Depends(admin_auth)):
    """Entscheidung des Teams in einem Fall: Notiz an beide Seiten, Fall schließen oder offen lassen."""
    b = _booking(db, booking_id)
    note = (body.get("note") or "").strip()[:600]
    decision = body.get("decision")
    if decision not in ("notiz", "abschliessen") or len(note) < 5:
        fail("Bitte eine Entscheidung und eine kurze Begründung (mindestens 5 Zeichen) angeben.")
    b.admin = list(b.admin or []) + [{"at": now_iso(), "decision": decision, "note": note}]
    db.add(Message(id="m" + uuid.uuid4().hex[:12], tool_id=b.tool_id, from_id=b.owner_id, to_id=b.renter_id,
                   text=f"Toolloop-Team: {note}", ts=now_iso(), kind="system"))
    if decision == "abschliessen":
        before = b.status
        if b.status in CASE_STATUS:
            b.status = "abgeschlossen"
            b.history = list(b.history or []) + [{"status": "abgeschlossen", "at": now_iso(), "by": "team"}]
        st = dict(b.deposit_state or {})
        if st.get("disputed"):
            st["resolved"] = {"at": now_iso(), "note": note}
            b.deposit_state = st
        log(db, None, "admin_case_closed", {"bookingId": b.id, "from": before})
    if body.get("blockRenter"):
        r = db.get(User, b.renter_id)
        r.blocked, r.blocked_reason = True, f"Fall {b.id}"
        db.execute(delete(AuthSession).where(AuthSession.user_id == r.id))
    if body.get("unlockTool"):
        db.get(Tool, b.tool_id).locked = False
    for uid in (b.owner_id, b.renter_id):
        notify(db, db.get(User, uid), "team", "Nachricht vom Toolloop-Team",
               f"Zu deiner Miete von „{db.get(Tool, b.tool_id).title}“: {note}", "#nachrichten")
    db.commit()
    bump()
    return admin_booking(b, db)


def mail_row(m: Mail) -> dict:
    return {"id": m.id, "createdAt": m.created_at, "to": m.to_addr, "kind": m.kind, "subject": m.subject,
            "status": m.status, "error": m.error, "userId": m.user_id}


@app.get("/api/admin/mails")
def admin_mails(q: str = Query(default=""), status: str = Query(default="alle"), kind: str = Query(default=""),
                page: int = Query(default=1), db: Session = Depends(get_db), _=Depends(admin_auth)):
    base = select(Mail)
    if q.strip():
        p = search_term(q)
        base = base.where(or_(func.lower(Mail.to_addr).like(p), func.lower(Mail.subject).like(p)))
    if kind:
        base = base.where(Mail.kind == kind)
    counts = {st: db.scalar(select(func.count()).select_from((base.where(Mail.status == st) if st != "alle" else base).subquery()))
              for st in ("alle", "fehler", "gesendet", "simuliert")}
    kinds = dict(db.execute(select(Mail.kind, func.count()).group_by(Mail.kind)).all())
    query = (base.where(Mail.status == status) if status != "alle" else base).order_by(Mail.created_at.desc(), Mail.id)
    out = paged(query, db, page, counts, mail_row)
    out["kinds"] = kinds
    return out


@app.get("/api/admin/mails/{mail_id}")
def admin_mail_detail(mail_id: str, db: Session = Depends(get_db), _=Depends(admin_auth)):
    m = db.get(Mail, mail_id) or fail("Mail nicht gefunden.", 404)
    return dict(mail_row(m), body=m.body)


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


@app.get("/admin", include_in_schema=False)
def admin_page():
    return FileResponse(ROOT / "admin.html", headers={"Cache-Control": "no-cache", "X-Robots-Tag": "noindex"})
