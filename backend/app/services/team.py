import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import AuthenticatedUser
from app.core.config import Settings
from app.core.private_access import WorkspaceAccess
from app.models import User, Workspace, WorkspaceInvitation, WorkspaceMembership
from app.schemas.team import (
    TeamInvitationAccepted,
    TeamInvitationCreate,
    TeamInvitationRead,
    TeamMemberRead,
    TeamOverviewRead,
)
from app.services.email import (
    EmailConfigurationError,
    EmailDeliveryError,
    email_is_configured,
    send_workspace_invitation,
)

INVITATION_TTL = timedelta(days=7)


class ActiveInvitationExists(Exception):
    pass


class AlreadyWorkspaceMember(Exception):
    pass


class InvitationDeliveryUnavailable(Exception):
    pass


class InvitationDeliveryFailed(Exception):
    pass


class InvalidInvitation(Exception):
    pass


class WorkspaceOwnerRemovalError(Exception):
    pass


def _aware(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def _invitation_status(invitation: WorkspaceInvitation, now: datetime) -> str:
    if invitation.accepted_at is not None:
        return "accepted"
    if invitation.revoked_at is not None:
        return "revoked"
    if _aware(invitation.expires_at) <= now:
        return "expired"
    return "pending"


async def list_team(
    session: AsyncSession,
    workspace_id: UUID,
    can_manage: bool,
) -> TeamOverviewRead:
    member_rows = await session.execute(
        select(
            User.id.label("user_id"),
            User.email,
            WorkspaceMembership.role,
            WorkspaceMembership.verified_at.label("joined_at"),
        )
        .join(WorkspaceMembership, WorkspaceMembership.user_id == User.id)
        .where(
            WorkspaceMembership.workspace_id == workspace_id,
            WorkspaceMembership.verified_at.is_not(None),
        )
        .order_by(WorkspaceMembership.verified_at, User.id)
    )
    invitations = (
        list(
            await session.scalars(
                select(WorkspaceInvitation)
                .where(WorkspaceInvitation.workspace_id == workspace_id)
                .order_by(WorkspaceInvitation.created_at.desc(), WorkspaceInvitation.id)
            )
        )
        if can_manage
        else []
    )
    now = datetime.now(UTC)
    return TeamOverviewRead(
        members=[TeamMemberRead.model_validate(row) for row in member_rows.mappings()],
        invitations=[
            TeamInvitationRead(
                id=invitation.id,
                email=invitation.email,
                role=invitation.role,
                created_at=invitation.created_at,
                expires_at=invitation.expires_at,
                status=_invitation_status(invitation, now),  # type: ignore[arg-type]
            )
            for invitation in invitations
        ],
        can_manage=can_manage,
    )


async def create_invitation(
    session: AsyncSession,
    settings: Settings,
    access: WorkspaceAccess,
    invitation_data: TeamInvitationCreate,
) -> TeamInvitationRead:
    if access.user_id is None:
        raise InvitationDeliveryUnavailable
    if not email_is_configured(settings):
        raise InvitationDeliveryUnavailable

    email = invitation_data.email.strip().casefold()
    existing_member = await session.scalar(
        select(WorkspaceMembership.workspace_id)
        .join(User, User.id == WorkspaceMembership.user_id)
        .where(
            WorkspaceMembership.workspace_id == access.workspace_id,
            WorkspaceMembership.verified_at.is_not(None),
            User.email == email,
        )
    )
    if existing_member is not None:
        raise AlreadyWorkspaceMember

    now = datetime.now(UTC)
    existing_invitation = await session.scalar(
        select(WorkspaceInvitation.id).where(
            WorkspaceInvitation.workspace_id == access.workspace_id,
            WorkspaceInvitation.email == email,
            WorkspaceInvitation.accepted_at.is_(None),
            WorkspaceInvitation.revoked_at.is_(None),
            WorkspaceInvitation.expires_at > now,
        )
    )
    if existing_invitation is not None:
        raise ActiveInvitationExists

    workspace = await session.get(Workspace, access.workspace_id)
    if workspace is None:
        raise InvalidInvitation

    raw_token = secrets.token_urlsafe(32)
    invitation = WorkspaceInvitation(
        workspace_id=access.workspace_id,
        email=email,
        role=invitation_data.role,
        token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        invited_by_user_id=access.user_id,
        expires_at=now + INVITATION_TTL,
    )
    session.add(invitation)
    await session.commit()
    await session.refresh(invitation)

    try:
        await send_workspace_invitation(
            settings,
            email,
            workspace.name,
            raw_token,
        )
    except EmailConfigurationError as error:
        invitation.revoked_at = datetime.now(UTC)
        await session.commit()
        raise InvitationDeliveryUnavailable from error
    except EmailDeliveryError as error:
        invitation.revoked_at = datetime.now(UTC)
        await session.commit()
        raise InvitationDeliveryFailed from error

    return TeamInvitationRead(
        id=invitation.id,
        email=invitation.email,
        role=invitation.role,
        created_at=invitation.created_at,
        expires_at=invitation.expires_at,
        status="pending",
    )


async def revoke_invitation(
    session: AsyncSession,
    workspace_id: UUID,
    invitation_id: UUID,
) -> WorkspaceInvitation | None:
    invitation = await session.scalar(
        select(WorkspaceInvitation).where(
            WorkspaceInvitation.id == invitation_id,
            WorkspaceInvitation.workspace_id == workspace_id,
        )
    )
    if invitation is None:
        return None
    if invitation.accepted_at is not None:
        raise InvalidInvitation
    if invitation.revoked_at is None:
        invitation.revoked_at = datetime.now(UTC)
        await session.commit()
        await session.refresh(invitation)
    return invitation


async def remove_member(
    session: AsyncSession,
    workspace_id: UUID,
    user_id: UUID,
) -> bool:
    membership = await session.scalar(
        select(WorkspaceMembership).where(
            WorkspaceMembership.workspace_id == workspace_id,
            WorkspaceMembership.user_id == user_id,
            WorkspaceMembership.verified_at.is_not(None),
        )
    )
    if membership is None:
        return False
    if membership.role == "owner":
        raise WorkspaceOwnerRemovalError
    await session.delete(membership)
    await session.commit()
    return True


async def accept_invitation(
    session: AsyncSession,
    identity: AuthenticatedUser,
    raw_token: str,
) -> TeamInvitationAccepted:
    if not identity.email:
        raise InvalidInvitation

    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    invitation = await session.scalar(
        select(WorkspaceInvitation)
        .where(WorkspaceInvitation.token_hash == token_hash)
        .with_for_update()
    )
    now = datetime.now(UTC)
    if (
        invitation is None
        or invitation.accepted_at is not None
        or invitation.revoked_at is not None
        or _aware(invitation.expires_at) <= now
        or invitation.email != identity.email.strip().casefold()
    ):
        raise InvalidInvitation

    user = await session.scalar(
        select(User).where(User.supabase_user_id == str(identity.auth_user_id))
    )
    if user is None:
        user = User(
            supabase_user_id=str(identity.auth_user_id),
            email=identity.email.strip().casefold(),
        )
        session.add(user)
        await session.flush()
    else:
        user.email = identity.email.strip().casefold()

    membership = await session.get(
        WorkspaceMembership,
        (invitation.workspace_id, user.id),
    )
    if membership is None:
        session.add(
            WorkspaceMembership(
                workspace_id=invitation.workspace_id,
                user_id=user.id,
                role="member",
                verified_at=now,
            )
        )
    elif membership.verified_at is None:
        membership.role = "member"
        membership.verified_at = now

    workspace = await session.get(Workspace, invitation.workspace_id)
    if workspace is None:
        raise InvalidInvitation
    invitation.accepted_at = now
    await session.commit()
    return TeamInvitationAccepted(
        workspace_id=workspace.id,
        workspace_slug=workspace.slug,
        role="member",
    )
