from fastapi import APIRouter, status

from app.core.db import transaction
from app.core.validation import PathId
from app.organizations import service
from app.organizations.schemas import OrganizationCreate, OrganizationUpdate

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("")
def list_organizations():
    with transaction() as conn:
        return service.list_organizations(conn)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_organization(data: OrganizationCreate):
    with transaction() as conn:
        return service.create_organization(conn, data)


@router.get("/{org_id}")
def get_organization(org_id: PathId):
    with transaction() as conn:
        return service.get_organization(conn, org_id)


@router.patch("/{org_id}")
def update_organization(org_id: PathId, data: OrganizationUpdate):
    with transaction() as conn:
        return service.update_organization(conn, org_id, data)


@router.get("/{org_id}/delete-impact")
def delete_impact(org_id: PathId):
    with transaction() as conn:
        return service.delete_impact(conn, org_id)


@router.delete("/{org_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization(org_id: PathId):
    with transaction() as conn:
        service.delete_organization(conn, org_id)
