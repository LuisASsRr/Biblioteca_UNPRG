from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.api.auth import Db, allow
from app.api.management import commit, require_row, view
from app.models.auth import Cuenta
from app.models.biblioteca import EscuelaProfesional, TipoUsuario, Usuario

router = APIRouter(prefix="/perfil", tags=["Perfil"])
Student = Annotated[Cuenta, Depends(allow("alumno"))]


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    Celular: Annotated[str | None, Field(max_length=24, pattern=r"^[0-9+() -]*$")] = None
    Direccion: Annotated[str | None, Field(max_length=240)] = None


def profile(db, account):
    if account.usuario_id is None:
        raise HTTPException(404, "Perfil no disponible.")
    return require_row(db, Usuario, account.usuario_id)


def profile_data(db: Db, row: Usuario, email: str):
    school = db.get(EscuelaProfesional, row.EscuelaID) if row.EscuelaID else None
    reader_type = db.get(TipoUsuario, row.TipoUsuarioID)
    return {
        **view(row),
        "email": email,
        "escuela": school.Nombre if school else None,
        "tipo_lector": reader_type.NombreTipo if reader_type else None,
        "foto": f"/api/imagenes/fotos/lectores/{row.UsuarioID}" if row.FotoMime else None,
    }


@router.get("")
def read_profile(db: Db, account: Student):
    return profile_data(db, profile(db, account), account.email)


@router.patch("")
def update_profile(data: ProfileUpdate, db: Db, account: Student):
    row = profile(db, account)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(row, key, (value or "").strip() or None)
    commit(db)
    return profile_data(db, row, account.email)
