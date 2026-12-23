from fastapi import APIRouter, status

from app.contacts import service
from app.contacts.schemas import ContactCreate, ContactUpdate
from app.core.db import transaction
from app.core.validation import PathId

router = APIRouter(prefix="/contacts", tags=["contacts"])


@router.get("")
def list_contacts():
    with transaction() as conn:
        return service.list_contacts(conn)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_contact(data: ContactCreate):
    with transaction() as conn:
        return service.create_contact(conn, data)


@router.get("/{contact_id}")
def get_contact(contact_id: PathId):
    with transaction() as conn:
        return service.get_contact(conn, contact_id)


@router.patch("/{contact_id}")
def update_contact(contact_id: PathId, data: ContactUpdate):
    with transaction() as conn:
        return service.update_contact(conn, contact_id, data)


@router.get("/{contact_id}/timeline")
def timeline(contact_id: PathId):
    with transaction() as conn:
        return service.timeline(conn, contact_id)


@router.get("/{contact_id}/delete-impact")
def delete_impact(contact_id: PathId):
    with transaction() as conn:
        return service.delete_impact(conn, contact_id)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(contact_id: PathId):
    with transaction() as conn:
        service.delete_contact(conn, contact_id)
