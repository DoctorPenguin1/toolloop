"""Mailversand (E17): Brevo über HTTP, ersatzweise SMTP, sonst nur simuliert.

Umgebungsvariablen (Zugangsdaten nie ins Repo, nur beim Hosting-Anbieter eintragen):
  BREVO_API_KEY   Schlüssel aus dem Brevo-Konto (Gratis-Tarif). Hat Vorrang vor SMTP.
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD   beliebiger SMTP-Anbieter (Port 587 mit STARTTLS, 465 mit SSL)
  MAIL_FROM       Absenderadresse; bei Brevo muss sie dort als Absender bestätigt sein
  MAIL_FROM_NAME  Anzeigename, Standard "Toolloop"

Ohne Schlüssel wird nichts verschickt: Die Mail landet nur in der Tabelle "mails" und ist im
Entwicklerbereich (/admin) zu sehen. So lässt sich die Registrierung lokal durchspielen.
"""
import json
import os
import smtplib
import ssl
import urllib.error
import urllib.request
import uuid
from email.message import EmailMessage
from html import escape
from typing import Optional

BREVO_API_KEY = os.environ.get("BREVO_API_KEY", "")
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
MAIL_FROM = os.environ.get("MAIL_FROM", "")
MAIL_FROM_NAME = os.environ.get("MAIL_FROM_NAME", "Toolloop")


def mode() -> str:
    if BREVO_API_KEY and MAIL_FROM:
        return "brevo"
    if SMTP_HOST and MAIL_FROM:
        return "smtp"
    return "simuliert"


def _html(text: str, link: Optional[str], button: Optional[str]) -> str:
    paras = "".join(f"<p style=\"margin:0 0 14px\">{escape(p)}</p>" for p in text.split("\n\n") if p.strip())
    btn = (f"<p style=\"margin:22px 0\"><a href=\"{escape(link)}\" style=\"background:#FFC21A;color:#1F2326;"
           f"padding:12px 20px;border-radius:22px;text-decoration:none;font-weight:700\">{escape(button)}</a></p>"
           f"<p style=\"font-size:12px;color:#6B6458\">Falls der Knopf nicht geht: {escape(link)}</p>") if link and button else ""
    return (f"<div style=\"font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1F2326;max-width:520px\">"
            f"<p style=\"font-size:22px;font-weight:700;margin:0 0 18px\">Tool<span style=\"color:#D99A00\">loop</span></p>"
            f"{paras}{btn}<p style=\"font-size:12px;color:#6B6458;margin-top:28px\">Toolloop ist ein Projekt von Studierenden "
            f"der DHBW Stuttgart in der Testphase. Diese Mail wurde automatisch verschickt.</p></div>")


def _send_brevo(to: str, subject: str, text: str, html: str):
    body = json.dumps({"sender": {"email": MAIL_FROM, "name": MAIL_FROM_NAME}, "to": [{"email": to}],
                       "subject": subject, "textContent": text, "htmlContent": html}).encode()
    req = urllib.request.Request("https://api.brevo.com/v3/smtp/email", data=body, method="POST",
                                 headers={"api-key": BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            if r.status >= 300:
                raise RuntimeError(f"Brevo antwortet {r.status}")
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Brevo antwortet {e.code}: {e.read()[:200].decode(errors='replace')}")


def _send_smtp(to: str, subject: str, text: str, html: str):
    msg = EmailMessage()
    msg["From"] = f"{MAIL_FROM_NAME} <{MAIL_FROM}>"
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)
    msg.add_alternative(html, subtype="html")
    if SMTP_PORT == 465:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, context=ssl.create_default_context(), timeout=10) as s:
            if SMTP_USER:
                s.login(SMTP_USER, SMTP_PASSWORD)
            s.send_message(msg)
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as s:
            s.starttls(context=ssl.create_default_context())
            if SMTP_USER:
                s.login(SMTP_USER, SMTP_PASSWORD)
            s.send_message(msg)


def send(db, Mail, now: str, to: str, kind: str, subject: str, text: str,
         link: Optional[str] = None, button: Optional[str] = None, user_id: Optional[str] = None) -> str:
    """Mail verschicken und im Ausgang ablegen. Gibt den Status zurück; wirft nie."""
    full_text = text + (f"\n\n{button}: {link}" if link else "")
    html = _html(text, link, button)
    status, error = "simuliert", None
    try:
        if mode() == "brevo":
            _send_brevo(to, subject, full_text, html)
            status = "gesendet"
        elif mode() == "smtp":
            _send_smtp(to, subject, full_text, html)
            status = "gesendet"
    except Exception as e:  # Versand darf die Registrierung nicht abbrechen
        status, error = "fehler", str(e)[:300]
    db.add(Mail(id="ml" + uuid.uuid4().hex[:12], created_at=now, user_id=user_id, to_addr=to, kind=kind,
                subject=subject, body=full_text, status=status, error=error))
    return status
