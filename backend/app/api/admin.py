import csv
from datetime import date, datetime, time, timedelta
from io import StringIO
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import Date, cast, delete, func, select, text
from sqlalchemy.exc import IntegrityError

from app.api.auth import AccountView, CurrentAccount, Db, Password, PASSWORD_HASH, allow, now
from app.api.management import commit, require_row, validated
from app.core.preferences import LIMA_TO_UTC, library_day, preferences
from app.models.auth import AlumnoImportado, Credencial, Cuenta
from app.models.biblioteca import ConfiguracionBiblioteca, Ejemplar, Libro, Personal, Prestamo, Reserva, Sancion, SemestreAcademico, Usuario

router = APIRouter(prefix="/administracion", tags=["Administración"])
Admin = Annotated[Cuenta, Depends(allow("administrador"))]
Staff = Annotated[Cuenta, Depends(allow("administrador", "bibliotecario"))]


class StudentRecord(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    datos: dict


class StudentBatch(BaseModel):
    alumnos: Annotated[list[StudentRecord], Field(min_length=1, max_length=500)]
    semestre_id: Annotated[int | None, Field(gt=0)] = None


class StaffAccount(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: Password
    rol: Literal["administrador", "bibliotecario"]
    personal_id: int


class AccountState(BaseModel):
    activa: bool


class PreferencesInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    nombre: Annotated[str, Field(min_length=1, max_length=150)]
    correo_soporte: EmailStr | None = None
    horario: Annotated[str | None, Field(max_length=200)] = None
    horas_reserva: Annotated[int, Field(ge=1, le=720)]
    max_renovaciones: Annotated[int, Field(ge=0, le=50)]


@router.post("/alumnos/importar", status_code=201)
def import_students(batch: StudentBatch, db: Db, account: Admin):
    if batch.semestre_id is not None:
        term = require_row(db, SemestreAcademico, batch.semestre_id)
        if term.EstaCancelado:
            raise HTTPException(409, "El semestre seleccionado está cancelado.")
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
        db.add(AlumnoImportado(usuario_id=reader.UsuarioID, email=record.email.casefold(), semestre_id=batch.semestre_id))
    commit(db)
    return {"importados": len(batch.alumnos)}


@router.get("/cuentas")
def accounts(
    db: Db, account: Admin, pagina: Annotated[int, Query(ge=1, le=9999)] = 1,
    q: Annotated[str, Query(max_length=100)] = "",
    rol: Literal["administrador", "bibliotecario", "alumno"] | None = None,
):
    query = select(Cuenta)
    if q.strip():
        query = query.where(Cuenta.email.contains(q.strip(), autoescape=True))
    if rol:
        query = query.where(Cuenta.rol == rol)
    rows = db.scalars(query.order_by(Cuenta.id).offset((pagina - 1) * 50).limit(50))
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


def configuration_view(row):
    return {
        "nombre": row.nombre, "correo_soporte": row.correo_soporte, "horario": row.horario,
        "zona_horaria": "America/Lima", "horas_reserva": row.horas_reserva,
        "max_renovaciones": row.max_renovaciones,
    }


@router.get("/biblioteca")
def library_identity(db: Db, account: CurrentAccount):
    row = preferences(db)
    return {"nombre": row.nombre, "correo_soporte": row.correo_soporte, "horario": row.horario}


@router.get("/configuracion")
def configuration(db: Db, account: Admin):
    return configuration_view(preferences(db))


@router.put("/configuracion")
def set_configuration(data: PreferencesInput, db: Db, account: Admin):
    row = db.scalar(
        select(ConfiguracionBiblioteca).with_hint(ConfiguracionBiblioteca, "WITH (UPDLOCK, HOLDLOCK)", dialect_name="mssql")
        .where(ConfiguracionBiblioteca.id == 1)
    )
    if row is None:
        row = ConfiguracionBiblioteca(id=1)
        db.add(row)
    for name, value in data.model_dump().items():
        setattr(row, name, value)
    commit(db)
    return configuration_view(row)


@router.get("/resumen")
def statistics(db: Db, account: Staff):
    def count(model, *filters):
        return db.scalar(select(func.count()).select_from(model).where(*filters))

    moment = now()
    today = library_day(moment)
    week_start = today - timedelta(days=6)

    def daily(column):
        day = cast(func.dateadd(text("hour"), text("-5"), column), Date)
        start = datetime.combine(week_start, time.min) + LIMA_TO_UTC
        end = datetime.combine(today + timedelta(days=1), time.min) + LIMA_TO_UTC
        return dict(db.execute(
            select(day, func.count()).where(column >= start, column < end).group_by(day)
        ).all())

    loans = daily(Prestamo.FechaPrestamo)
    returns = daily(Prestamo.FechaDevolucionReal)
    days = [week_start + timedelta(days=offset) for offset in range(7)]
    loan_titles = select(
        Prestamo.PrestamoID, Libro.Titulo, Prestamo.FechaPrestamo, Prestamo.FechaDevolucionPrevista,
    ).join(Ejemplar, Prestamo.EjemplarID == Ejemplar.EjemplarID).join(Libro, Ejemplar.LibroID == Libro.LibroID)
    recent_loans = db.execute(loan_titles.order_by(Prestamo.FechaPrestamo.desc()).limit(3)).all()
    upcoming_loans = db.execute(
        loan_titles.where(Prestamo.FechaDevolucionReal.is_(None)).order_by(Prestamo.FechaDevolucionPrevista).limit(5)
    ).all()
    return {
        "libros": count(Libro),
        "ejemplares_disponibles": count(Ejemplar, Ejemplar.Estado == "Disponible"),
        "lectores": count(Usuario),
        "prestamos_activos": count(Prestamo, Prestamo.FechaDevolucionReal.is_(None)),
        "prestamos_devueltos": count(Prestamo, Prestamo.FechaDevolucionReal.is_not(None)),
        "reservas_pendientes": count(Reserva, Reserva.EstadoReserva == "Pendiente", Reserva.FechaVencimiento > now()),
        "sanciones": count(Sancion),
        "prestamos_hoy": loans.get(today, 0),
        "devoluciones_hoy": returns.get(today, 0),
        "por_vencer": count(
            Prestamo, Prestamo.FechaDevolucionReal.is_(None),
            Prestamo.FechaDevolucionPrevista.between(moment, moment + timedelta(hours=48)),
        ),
        "circulacion_semanal": [
            {"fecha": day, "prestamos": loans.get(day, 0), "devoluciones": returns.get(day, 0)} for day in days
        ],
        "actividad": [{"id": key, "titulo": title, "fecha": issued} for key, title, issued, _due in recent_loans],
        "atenciones": [{"id": key, "titulo": title, "fecha": due} for key, title, _issued, due in upcoming_loans],
    }


def loan_report(db: Db, desde: date, hasta: date, limit: int):
    days = (hasta - desde).days
    if not 0 <= days <= 366 or hasta == date.max:
        raise HTTPException(422, "Selecciona un intervalo de hasta 366 días.")
    start = datetime.combine(desde, time.min) + LIMA_TO_UTC
    end = datetime.combine(hasta + timedelta(days=1), time.min) + LIMA_TO_UTC
    query = select(
        Prestamo.PrestamoID, Prestamo.UsuarioID, Prestamo.EjemplarID, Prestamo.FechaPrestamo,
        Prestamo.FechaDevolucionPrevista, Prestamo.FechaDevolucionReal, Prestamo.EstadoPrestamo,
    ).where(Prestamo.FechaPrestamo >= start, Prestamo.FechaPrestamo < end).order_by(Prestamo.PrestamoID).limit(limit)
    return db.execute(query).all()


@router.get("/reportes/prestamos")
def preview_loans(db: Db, account: Admin, desde: date, hasta: date):
    rows = loan_report(db, desde, hasta, 101)
    return {"registros": [dict(row._mapping) for row in rows[:100]], "truncado": len(rows) > 100}


@router.get("/reportes/prestamos.csv")
def export_loans(db: Db, account: Admin, desde: date, hasta: date):
    rows = loan_report(db, desde, hasta, 10001)
    if len(rows) > 10000:
        raise HTTPException(422, "Reduce el intervalo para exportar hasta 10 000 registros.")
    output = StringIO()
    writer = csv.writer(output)
    writer.writerow(("Préstamo", "Lector", "Ejemplar", "Inicio", "Vencimiento", "Devolución", "Estado"))
    for *fields, state in rows:
        if state.lstrip().startswith(("=", "+", "-", "@")):
            state = "'" + state
        writer.writerow((*fields, state))
    return Response(
        content="\ufeff" + output.getvalue(), media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="prestamos.csv"'},
    )
