import asyncio
import smtplib
import ssl
from email.message import EmailMessage
from urllib.parse import quote

import httpx

from app.core.config import Settings


class EmailConfigurationError(Exception):
    pass


class EmailDeliveryError(Exception):
    pass


def email_is_configured(settings: Settings) -> bool:
    return _supabase_auth_is_configured(settings) or bool(
        settings.smtp_host.strip() and settings.alert_email_from.strip()
    )


def _supabase_admin_key(settings: Settings) -> str:
    return settings.supabase_secret_key.strip() or settings.supabase_service_role_key.strip()


def _supabase_auth_is_configured(settings: Settings) -> bool:
    return bool(settings.supabase_url.strip() and _supabase_admin_key(settings))


def _invitation_redirect_url(settings: Settings, token: str) -> str:
    callback = f"{settings.app_url.rstrip('/')}/auth/callback"
    next_path = f"/accept-invitation#token={quote(token, safe='')}"
    return f"{callback}?next={quote(next_path, safe='')}"


def _response_error_code(response: httpx.Response) -> str | None:
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    code = payload.get("code")
    return code if isinstance(code, str) else None


async def _send_supabase_invitation(
    settings: Settings,
    recipient: str,
    workspace_name: str,
    token: str,
) -> None:
    supabase_url = settings.supabase_url.rstrip("/")
    admin_key = _supabase_admin_key(settings)
    headers = {"apikey": admin_key}
    if not admin_key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {admin_key}"
    redirect_to = _invitation_redirect_url(settings, token)
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f"{supabase_url}/auth/v1/invite",
                headers=headers,
                json={
                    "email": recipient,
                    "redirect_to": redirect_to,
                    "data": {"workspace_name": workspace_name},
                },
            )
            if response.status_code == 422 and _response_error_code(response) == "email_exists":
                response = await client.post(
                    f"{supabase_url}/auth/v1/otp",
                    headers=headers,
                    json={
                        "email": recipient,
                        "create_user": False,
                        "redirect_to": redirect_to,
                    },
                )
    except httpx.HTTPError as error:
        raise EmailDeliveryError("Supabase Auth could not send the invitation email.") from error

    if response.is_error:
        raise EmailDeliveryError("Supabase Auth could not send the invitation email.")


async def send_workspace_invitation(
    settings: Settings,
    recipient: str,
    workspace_name: str,
    token: str,
) -> None:
    if not email_is_configured(settings):
        raise EmailConfigurationError("Supabase Auth or SMTP email delivery must be configured.")
    if _supabase_auth_is_configured(settings):
        await _send_supabase_invitation(settings, recipient, workspace_name, token)
        return
    if bool(settings.smtp_username.strip()) != bool(settings.smtp_password.strip()):
        raise EmailConfigurationError("SMTP username and password must be configured together.")

    invite_url = (
        f"{settings.app_url.rstrip('/')}/accept-invitation#token={quote(token, safe='')}"
    )
    message = EmailMessage()
    message["Subject"] = f"Invitation to join {workspace_name} on AgentGuard"
    message["From"] = settings.alert_email_from
    message["To"] = recipient
    message.set_content(
        f"You have been invited to join {workspace_name} on AgentGuard.\n\n"
        f"Accept the invitation: {invite_url}\n\n"
        "This link expires in seven days and can be used once. If you did not expect "
        "this invitation, you can ignore this email."
    )

    def deliver() -> None:
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
                smtp.ehlo()
                if settings.smtp_starttls:
                    smtp.starttls(context=ssl.create_default_context())
                    smtp.ehlo()
                if settings.smtp_username.strip():
                    smtp.login(settings.smtp_username, settings.smtp_password)
                smtp.send_message(message)
        except (OSError, smtplib.SMTPException) as error:
            raise EmailDeliveryError("Invitation email could not be delivered.") from error

    await asyncio.to_thread(deliver)
