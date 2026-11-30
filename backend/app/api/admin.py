from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.api.auth import AccountView, Db, Password, PASSWORD_HASH, allow, now
from app.api.management import commit, require_row, validated
from app.core.config import settings
from app.models.auth import AlumnoImportado, Credencial, Cuenta
from app.models.biblioteca import Ejemplar, Libro, Personal, Prestamo, Reserva, Sancion, Usuario

router = APIRouter(prefix="/administracion", tags=["Administración"])
Admin = Annotated[Cuenta, Depends(allow("administrador"))]
Staff = Annotated[Cuenta, Depends(allow("administrador", "bibliotecario"))]


class StudentRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    datos: dict


class StudentBatch(BaseModel):
    alumnos: Annotated[list[StudentRecord], Field(min_length=1, max_length=500)]


class StaffAccount(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: Password
    rol: Literal["administrador", "bibliotecario"]
    personal_id: int


class AccountState(BaseModel):
    activa: bool


@router.post("/alumnos/importar", status_code=201)
def import_students(batch: StudentBatch, db: Db, account: Admin):
    for record in batch.alumnos:
        data = validated(db, Usuario, record.datos)
        code = (data["CodigoUniversitario"] or "").strip()
        if not code:
            raise HTTPException(422, "Cada alumno necesita un código universitario.")
        reader = Usuario(**{**data, "CodigoUniversitario": code})
        db.add(reader)
        try:
            db.flush()
        except IntegrityError:
            raise HTTPException(409, "El padrón incluye registros duplicados o referencias inválidas.") from None
        db.add(AlumnoImportado(usuario_id=reader.UsuarioID, email=record.email.casefold()))
    commit(db)
    return {"importados": len(batch.alumnos)}


@router.get("/cuentas")
def accounts(db: Db, account: Admin, pagina: Annotated[int, Query(ge=1, le=9999)] = 1):
    rows = db.scalars(select(Cuenta).order_by(Cuenta.id).offset((pagina - 1) * 50).limit(50))
    return [
        {**AccountView.model_validate(row).model_dump(), "activa": row.activa, "verificada": row.verificada}
        for row in rows
    ]


@router.post("/cuentas", response_model=AccountView, status_code=201)
def create_staff_account(data: StaffAccount, db: Db, account: Admin):
    require_row(db, Personal, data.personal_id)
    row = Cuenta(
        email=data.email.casefold(), password_hash=PASSWORD_HASH.hash(data.password),
        rol=data.rol, personal_id=data.personal_id, activa=True, verificada=True,
    )
    db.add(row)
    commit(db)
    return row


@router.patch("/cuentas/{key}", status_code=204)
def set_account_state(key: int, data: AccountState, db: Db, account: Admin):
    if key == account.id and not data.activa:
        raise HTTPException(409, "No puedes desactivar tu propia cuenta.")
    row = require_row(db, Cuenta, key)
    row.activa = data.activa
    if not row.activa:
        db.execute(delete(Credencial).where(Credencial.cuenta_id == key))
    commit(db)


@router.get("/configuracion")
def configuration(account: Admin):
    return {
        "horas_reserva": settings().reservation_hours,
        "max_renovaciones": settings().max_renewals,
    }


@router.get("/resumen")
def statistics(db: Db, account: Staff):
    def count(model, *filters):
        return db.scalar(select(func.count()).select_from(model).where(*filters))

    return {
        "libros": count(Libro),
        "ejemplares_disponibles": count(Ejemplar, Ejemplar.Estado == "Disponible"),
        "lectores": count(Usuario),
        "prestamos_activos": count(Prestamo, Prestamo.FechaDevolucionReal.is_(None)),
        "prestamos_devueltos": count(Prestamo, Prestamo.FechaDevolucionReal.is_not(None)),
        "reservas_pendientes": count(Reserva, Reserva.EstadoReserva == "Pendiente", Reserva.FechaVencimiento > now()),
        "sanciones": count(Sancion),
    }
