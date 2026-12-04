from uuid import UUID

from fastapi import APIRouter, HTTPException, status

from app.core.auth import AuthenticatedUserDependency
from app.core.config import get_settings
from app.core.private_access import WorkspaceDependency, WorkspaceOwnerDependency
from app.db.session import SessionDependency
from app.schemas.team import (
    TeamInvitationAccept,
    TeamInvitationAccepted,
    TeamInvitationCreate,
    TeamInvitationRead,
    TeamOverviewRead,
)
from app.services import team as team_service

router = APIRouter(tags=["workspace team"])


@router.get("/w/{workspace_slug}/settings/team", response_model=TeamOverviewRead)
async def read_team(
    session: SessionDependency,
    access: WorkspaceDependency,
) -> TeamOverviewRead:
    return await team_service.list_team(
        session,
        access.workspace_id,
        can_manage=access.role == "owner",
    )


@router.post(
    "/w/{workspace_slug}/settings/team/invitations",
    response_model=TeamInvitationRead,
    status_code=status.HTTP_201_CREATED,
)
async def invite_team_member(
    invitation_data: TeamInvitationCreate,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> TeamInvitationRead:
    try:
        return await team_service.create_invitation(
            session,
            get_settings(),
            access,
            invitation_data,
        )
    except team_service.InvitationDeliveryUnavailable as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Workspace invitations require a Supabase Auth server key or "
                "configured SMTP delivery."
            ),
        ) from error
    except team_service.InvitationDeliveryFailed as error:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The invitation could not be delivered. No active invitation remains.",
        ) from error
    except team_service.AlreadyWorkspaceMember as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email is already a verified workspace member.",
        ) from error
    except team_service.ActiveInvitationExists as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An active invitation already exists for this email.",
        ) from error
    except team_service.InvalidInvitation as error:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found") from error


@router.delete(
    "/w/{workspace_slug}/settings/team/invitations/{invitation_id}",
    response_model=TeamInvitationRead,
)
async def cancel_team_invitation(
    invitation_id: UUID,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> TeamInvitationRead:
    try:
        invitation = await team_service.revoke_invitation(
            session,
            access.workspace_id,
            invitation_id,
        )
    except team_service.InvalidInvitation as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An accepted invitation cannot be revoked.",
        ) from error
    if invitation is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found")
    return TeamInvitationRead(
        id=invitation.id,
        email=invitation.email,
        role=invitation.role,
        created_at=invitation.created_at,
        expires_at=invitation.expires_at,
        status="revoked",
    )


@router.delete(
    "/w/{workspace_slug}/settings/team/members/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def remove_team_member(
    user_id: UUID,
    session: SessionDependency,
    access: WorkspaceOwnerDependency,
) -> None:
    try:
        removed = await team_service.remove_member(session, access.workspace_id, user_id)
    except team_service.WorkspaceOwnerRemovalError as error:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Workspace owners cannot be removed; transfer ownership first.",
        ) from error
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found")


@router.post(
    "/invitations/accept",
    response_model=TeamInvitationAccepted,
)
async def accept_team_invitation(
    request: TeamInvitationAccept,
    session: SessionDependency,
    identity: AuthenticatedUserDependency,
) -> TeamInvitationAccepted:
    try:
        return await team_service.accept_invitation(session, identity, request.token)
    except team_service.InvalidInvitation as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation is invalid, expired, used, or does not match your verified account.",
        ) from error
