"""Datenmodell der App (Rohdaten-Schicht für die spätere Pipeline).

Spaltennamen in snake_case; die API liefert sie in camelCase an das Frontend.
Datumswerte ohne Uhrzeit sind ISO-Strings (YYYY-MM-DD), Zeitpunkte ISO mit Z (UTC).
"""
from typing import Optional

from sqlalchemy import Boolean, JSON, ForeignKey, Integer, String, Text, LargeBinary
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    district: Mapped[str] = mapped_column(String(80))
    # Wohnlage in km relativ zur Stuttgarter Mitte; wird nach außen nur gerundet herausgegeben
    x: Mapped[float]
    y: Mapped[float]
    loc_source: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)  # "gps" = ungefährer Standort aus dem Browser (L1)
    member_since: Mapped[str] = mapped_column(String(10))
    # Echte Konten (MVP): Testpersonen aus dem Generator haben keine E-Mail
    email: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    pw_hash: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    terms_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)  # Bedingungen bestätigt
    # Echte Registrierung (M3, M4): voller Name nur für den Mietvertrag, E-Mail-Bestätigung, Passwort zurücksetzen
    full_name: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    email_verified_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    verify_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    verify_sent_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    reset_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    reset_expires: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    # Sperre durch das Team (A7), z. B. nach Nichtrückgabe
    blocked: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    blocked_reason: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)


class Tool(Base):
    __tablename__ = "tools"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(80))
    category: Mapped[str] = mapped_column(String(40), index=True)
    condition: Mapped[str] = mapped_column(String(20))
    price_per_day: Mapped[int] = mapped_column(Integer)
    description: Mapped[str] = mapped_column(Text, default="")
    photos: Mapped[list] = mapped_column(JSON, default=list)  # URLs
    buffer_days: Mapped[int] = mapped_column(Integer, default=1)
    locked: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)  # gesperrt nach Schadensmeldung
    deposit: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)  # Kaution in Euro (S2), geht direkt an den Vermieter
    created_at: Mapped[str] = mapped_column(String(10))
    # Verfügbarkeit (B4): pausiert und einzelne gesperrte Tage ["2026-12-24", …]
    paused: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    blocked_dates: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    # Löschen (V6): nur ausgeblendet, damit Buchungen, Verträge und Bewertungen erhalten bleiben
    deleted_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    # Beispiel-Inserat des Teams (D6): sichtbar, aber nicht mietbar
    example: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)


class Booking(Base):
    __tablename__ = "bookings"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    tool_id: Mapped[str] = mapped_column(ForeignKey("tools.id"), index=True)
    renter_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    start: Mapped[str] = mapped_column(String(10))
    end: Mapped[str] = mapped_column(String(10))
    days: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), index=True)
    message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(10))
    handover: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)  # {photos, note, by, at}
    returned: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    history: Mapped[list] = mapped_column(JSON, default=list)  # [{status, at, by}]
    damage: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)  # {by, role, photos, note, amount, refund, at}
    # MVP: Schutz-Wunsch des Mieters ("mit" | "ohne") und Preis, der dabei angezeigt wurde
    protection: Mapped[Optional[str]] = mapped_column(String(10), nullable=True)
    protection_fee: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    # MVP: Geld fließt von Hand bei der Übergabe; der Vermieter bestätigt den Eingang {amount, method, at, by}
    paid: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    # Kaution von Hand (S2, E15): Betrag bei der Anfrage; {received:{at,by}, returned:{at,by,kept,reason}, disputed:{at,by,note}}
    deposit: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    deposit_state: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    # Mietvertrag (V4, E16): {version, text, hash, owner:{at}, renter:{at,hash}, addenda:[...]}
    contract: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    # Nichtrückgabe, Verlust, Diebstahl (S3, E15): {by, role, kind, note, policeRef, photos, at}
    loss: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    # Notizen und Entscheidungen des Teams (A7): [{at, decision, note}]
    admin: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    booking_id: Mapped[str] = mapped_column(ForeignKey("bookings.id"), index=True)
    from_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    to_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    tool_id: Mapped[str] = mapped_column(ForeignKey("tools.id"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # mieter | vermieter
    stars: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[str] = mapped_column(String(10))


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    tool_id: Mapped[str] = mapped_column(ForeignKey("tools.id"), index=True)
    from_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    to_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    text: Mapped[str] = mapped_column(Text)
    ts: Mapped[str] = mapped_column(String(30))
    kind: Mapped[str] = mapped_column(String(10), default="text")  # text | system


class Favorite(Base):
    __tablename__ = "favorites"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    tool_id: Mapped[str] = mapped_column(ForeignKey("tools.id"), primary_key=True)
    ts: Mapped[str] = mapped_column(String(30))


class Read(Base):
    """Bis wann eine Person eine Unterhaltung gelesen hat."""
    __tablename__ = "reads"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    conv_key: Mapped[str] = mapped_column(String(80), primary_key=True)
    ts: Mapped[str] = mapped_column(String(30))


class Event(Base):
    """App-Ereignisse: Datenquelle für Pipeline und Dashboard (Sprint 3)."""
    __tablename__ = "events"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ts: Mapped[str] = mapped_column(String(30), index=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, index=True)
    type: Mapped[str] = mapped_column(String(40), index=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)


class Upload(Base):
    """Hochgeladene Fotos. Liegen in der Datenbank, weil Hosting-Dienste wie Render keine dauerhafte Festplatte haben."""
    __tablename__ = "uploads"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    mime: Mapped[str] = mapped_column(String(20))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[str] = mapped_column(String(32))


class AuthSession(Base):
    """Anmeldung eines echten Kontos (Token im Browser, hier nur der Hash)."""
    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[str] = mapped_column(String(30))


class Mail(Base):
    """Ausgang aller Mails (A7): versendet, fehlgeschlagen oder nur simuliert (ohne Mail-Schlüssel)."""
    __tablename__ = "mails"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    created_at: Mapped[str] = mapped_column(String(30), index=True)
    user_id: Mapped[Optional[str]] = mapped_column(String(32), nullable=True, index=True)
    to_addr: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(30))
    subject: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20))  # gesendet | fehler | simuliert
    error: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
