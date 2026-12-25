"""Outgoing email. Without SMTP settings the message is written to the log instead.

Emails are sent after the database transaction commits (FastAPI background task),
so a rolled-back change never sends one.
"""

import logging
import smtplib
from email.message import EmailMessage

from fastapi import BackgroundTasks

from app.core.config import settings

log = logging.getLogger("app.email")


def _send(to: str, subject: str, body: str) -> None:
    if settings.email_is_logged:
        log.info("EMAIL to=%s subject=%s\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.email_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_user:
                smtp.login(settings.smtp_user, settings.smtp_password)
            smtp.send_message(msg)
    except (OSError, smtplib.SMTPException):
        log.exception("Could not send email to %s (%s)", to, subject)


def send(tasks: BackgroundTasks, to: str, subject: str, body: str) -> None:
    tasks.add_task(_send, to, subject, f"{body}\n\n— {settings.firm_name}")
