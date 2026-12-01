from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select

from app.api.auth import CurrentAccount, Db, allow, now
from app.api.management import commit, locked_row, require_row, view
from app.core.config import settings
from app.models.auth import Cuenta
from app.models.biblioteca import (
    Ejemplar, Libro, Prestamo, RenovacionPrestamo, Reserva, Sancion, SemestreAcademico,
    TipoPrestamo, TipoSancion, Usuario,
)

router = APIRouter(prefix="/circulacion", tags=["Circulación"])
Staff = Annotated[Cuenta, Depends(allow("administrador", "bibliotecario"))]
Student = Annotated[Cuenta, Depends(allow("alumno"))]
Id = Annotated[int, Field(gt=0)]
Page = Annotated[int, Query(ge=1, le=9999)]
STATES = {"prestamos": Prestamo, "reservas": Reserva, "sanciones": Sancion}


class ReservationInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    libro_id: Id


class LoanInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    usuario_id: Id
    ejemplar_id: Id
    semestre_id: Id
    tipo_prestamo_id: Id
    reserva_id: Id | None = None


class SanctionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    usuario_id: Id
    tipo_sancion_id: Id
    prestamo_id: Id | None = None
    descripcion: Annotated[str, Field(min_length=1, max_length=1000)]


def reader_id(account):
    if account.usuario_id is None:
        raise HTTPException(409, "La cuenta no está vinculada a un lector.")
    return account.usuario_id


def active_reservations(book_id, timestamp):
    return select(Reserva).where(
        Reserva.LibroID == book_id, Reserva.EstadoReserva == "Pendiente", Reserva.FechaVencimiento > timestamp,
    )


@router.get("/{recurso}")
def list_transactions(recurso: str, db: Db, account: CurrentAccount, pagina: Page = 1, estado: str | None = None):
    model = STATES.get(recurso)
    if model is None:
        raise HTTPException(404, "Recurso no encontrado.")
    stmt = select(model)
    if account.rol == "alumno":
        stmt = stmt.where(model.UsuarioID == reader_id(account))
    elif account.rol not in {"administrador", "bibliotecario"}:
        raise HTTPException(403, "No tienes permiso para esta operación.")
    timestamp = now()
    if model is Prestamo:
        state_filters = {
            "activos": Prestamo.FechaDevolucionReal.is_(None),
            "historial": Prestamo.FechaDevolucionReal.is_not(None),
        }
        stmt = stmt.add_columns(Libro.Titulo).join(Ejemplar, Prestamo.EjemplarID == Ejemplar.EjemplarID).join(Libro, Ejemplar.LibroID == Libro.LibroID)
    elif model is Reserva:
        state_filters = {
            "pendientes": (Reserva.EstadoReserva == "Pendiente") & (Reserva.FechaVencimiento > timestamp),
            "vencidas": (Reserva.EstadoReserva == "Vencida") | (
                (Reserva.EstadoReserva == "Pendiente") & (Reserva.FechaVencimiento <= timestamp)
            ),
            "atendidas": Reserva.EstadoReserva == "Atendida",
            "canceladas": Reserva.EstadoReserva == "Cancelada",
        }
        stmt = stmt.add_columns(Libro.Titulo).join(Libro, Reserva.LibroID == Libro.LibroID)
    else:
        state_filters = {}
    if estado:
        if estado not in state_filters:
            raise HTTPException(422, "El filtro de estado no corresponde al recurso.")
        stmt = stmt.where(state_filters[estado])
    primary = next(iter(model.__table__.primary_key.columns))
    stmt = stmt.order_by(primary.desc()).offset((pagina - 1) * 50).limit(50)
    if model is Sancion:
        return [view(row) for row in db.scalars(stmt)]
    return [{**view(row), "LibroTitulo": title} for row, title in db.execute(stmt)]


@router.post("/reservas", status_code=201)
def reserve(data: ReservationInput, db: Db, account: Student):
    usuario_id = reader_id(account)
    locked_row(db, Libro, Libro.LibroID, data.libro_id)
    timestamp = now()
    active = active_reservations(data.libro_id, timestamp)
    if db.scalar(active.where(Reserva.UsuarioID == usuario_id)) is not None:
        raise HTTPException(409, "Ya tienes una reserva activa de este libro.")
    total = db.scalar(select(func.count()).select_from(Ejemplar).where(
        Ejemplar.LibroID == data.libro_id, Ejemplar.Estado == "Disponible",
    ))
    held = db.scalar(select(func.count()).select_from(active.subquery()))
    if total <= held:
        raise HTTPException(409, "No hay ejemplares disponibles para reserva.")
    row = Reserva(
        UsuarioID=usuario_id, LibroID=data.libro_id, EstadoReserva="Pendiente",
        FechaReserva=timestamp, FechaVencimiento=timestamp + timedelta(hours=settings().reservation_hours),
    )
    db.add(row)
    commit(db)
    return view(row)


@router.post("/reservas/{key}/cancelar")
def cancel(key: int, db: Db, account: CurrentAccount):
    row = locked_row(db, Reserva, Reserva.ReservaID, key)
    if account.rol == "alumno" and row.UsuarioID != reader_id(account):
        raise HTTPException(404, "Reserva no encontrada.")
    if account.rol not in {"alumno", "administrador", "bibliotecario"}:
        raise HTTPException(403, "No tienes permiso para esta operación.")
    if row.EstadoReserva != "Pendiente":
        raise HTTPException(409, "La reserva ya fue atendida o cancelada.")
    row.EstadoReserva = "Cancelada"
    commit(db)
    return view(row)


@router.post("/prestamos", status_code=201)
def loan(data: LoanInput, db: Db, account: Staff):
    if account.personal_id is None:
        raise HTTPException(409, "La cuenta debe estar vinculada a un registro de personal.")
    require_row(db, Usuario, data.usuario_id)
    item = require_row(db, Ejemplar, data.ejemplar_id)
    libro_id = item.LibroID
    locked_row(db, Libro, Libro.LibroID, libro_id)
    item = locked_row(db, Ejemplar, Ejemplar.EjemplarID, data.ejemplar_id)
    if item.LibroID != libro_id or item.Estado != "Disponible":
        raise HTTPException(409, "El ejemplar ya no está disponible.")
    term = require_row(db, SemestreAcademico, data.semestre_id)
    kind = require_row(db, TipoPrestamo, data.tipo_prestamo_id)
    timestamp = now()
    if term.EstaCancelado or not term.FechaInicio.date() <= timestamp.date() <= term.FechaFin.date():
        raise HTTPException(409, "El semestre seleccionado no está vigente.")
    if not kind.DuracionHoras or kind.DuracionHoras < 1:
        raise HTTPException(409, "Configura la duración del tipo de préstamo.")
    if data.reserva_id is not None:
        reservation = locked_row(db, Reserva, Reserva.ReservaID, data.reserva_id)
        if (
            reservation.LibroID != libro_id or reservation.UsuarioID != data.usuario_id
            or reservation.EstadoReserva != "Pendiente" or reservation.FechaVencimiento <= timestamp
        ):
            raise HTTPException(409, "La reserva no corresponde a este préstamo.")
        reservation.EstadoReserva = "Atendida"
        reservation.PersonalID = account.personal_id
    else:
        total = db.scalar(select(func.count()).select_from(Ejemplar).where(
            Ejemplar.LibroID == libro_id, Ejemplar.Estado == "Disponible",
        ))
        held = db.scalar(select(func.count()).select_from(active_reservations(libro_id, timestamp).subquery()))
        if total <= held:
            raise HTTPException(409, "Los ejemplares disponibles están reservados.")
    row = Prestamo(
        EjemplarID=item.EjemplarID, UsuarioID=data.usuario_id, PersonalID=account.personal_id,
        ReservaID=data.reserva_id, TipoPrestamoID=data.tipo_prestamo_id, SemestreID=data.semestre_id,
        SemestreAcademicoSemestreID=data.semestre_id, FechaPrestamo=timestamp,
        FechaDevolucionPrevista=timestamp + timedelta(hours=kind.DuracionHoras), EstadoPrestamo="Activo",
    )
    item.Estado = "Prestado"
    db.add(row)
    commit(db)
    return view(row)


@router.post("/prestamos/{key}/devolver")
def return_loan(key: int, db: Db, account: Staff):
    row = locked_row(db, Prestamo, Prestamo.PrestamoID, key)
    if row.FechaDevolucionReal is not None:
        return view(row)
    item = locked_row(db, Ejemplar, Ejemplar.EjemplarID, row.EjemplarID)
    row.FechaDevolucionReal = now()
    row.EstadoPrestamo = "Devuelto"
    item.Estado = "Disponible"
    commit(db)
    return view(row)


@router.post("/prestamos/{key}/renovar")
def renew(key: int, db: Db, account: Staff):
    row = locked_row(db, Prestamo, Prestamo.PrestamoID, key)
    timestamp = now()
    if row.FechaDevolucionReal is not None or row.FechaDevolucionPrevista < timestamp:
        raise HTTPException(409, "El préstamo ya fue devuelto o está vencido.")
    count = db.scalar(select(func.count()).select_from(RenovacionPrestamo).where(
        RenovacionPrestamo.PrestamoID == key,
    ))
    if count >= settings().max_renewals:
        raise HTTPException(409, "El préstamo alcanzó el máximo de renovaciones.")
    kind = require_row(db, TipoPrestamo, row.TipoPrestamoID)
    if not kind.DuracionHoras or kind.DuracionHoras < 1:
        raise HTTPException(409, "Configura la duración del tipo de préstamo.")
    previous = row.FechaDevolucionPrevista
    row.FechaDevolucionPrevista = previous + timedelta(hours=kind.DuracionHoras)
    db.add(RenovacionPrestamo(
        PrestamoID=key, FechaRenovacion=timestamp,
        FechaDevolucionAnterior=previous, FechaDevolucionNueva=row.FechaDevolucionPrevista,
    ))
    commit(db)
    return view(row)


@router.post("/sanciones", status_code=201)
def create_sanction(data: SanctionInput, db: Db, account: Staff):
    if account.personal_id is None:
        raise HTTPException(409, "La cuenta debe estar vinculada a un registro de personal.")
    require_row(db, Usuario, data.usuario_id)
    kind = require_row(db, TipoSancion, data.tipo_sancion_id)
    if kind.MontoSancion < 0:
        raise HTTPException(409, "El tipo de sanción tiene un monto inválido.")
    if data.prestamo_id:
        loan = require_row(db, Prestamo, data.prestamo_id)
        if loan.UsuarioID != data.usuario_id:
            raise HTTPException(422, "El préstamo no pertenece al lector indicado.")
    row = Sancion(
        UsuarioID=data.usuario_id, TipoSancionID=data.tipo_sancion_id, PersonalID=account.personal_id,
        PrestamoID=data.prestamo_id, Descripcion=data.descripcion, FechaReporte=now(),
        EstadoIncidencia="Pendiente", MontoMulta=kind.MontoSancion,
        EstadoPago="Pendiente" if kind.MontoSancion else "No aplica",
    )
    db.add(row)
    commit(db)
    return view(row)


@router.post("/sanciones/{key}/resolver")
def resolve_sanction(key: int, db: Db, account: Staff):
    row = locked_row(db, Sancion, Sancion.SancionID, key)
    if row.FechaResolucion is None:
        row.FechaResolucion = now()
        row.EstadoIncidencia = "Resuelta"
        commit(db)
    return view(row)
