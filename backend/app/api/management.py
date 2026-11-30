from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, Field, ValidationError, create_model
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.api.auth import CurrentAccount, Db
from app.models import biblioteca as m

router = APIRouter(prefix="/gestion", tags=["Gestión"])

# Los recursos con estados transaccionales tienen sus propias rutas.
ADMIN = {
    "lectores": m.Usuario,
    "personal": m.Personal,
    "facultades": m.Facultad,
    "escuelas": m.EscuelaProfesional,
    "semestres": m.SemestreAcademico,
    "tipos-usuario": m.TipoUsuario,
    "tipos-prestamo": m.TipoPrestamo,
    "tipos-sancion": m.TipoSancion,
}
STAFF = {
    "autores": m.Autor,
    "editoriales": m.Editorial,
    "categorias": m.Categoria,
    "ciudades": m.Ciudad,
    "libros": m.Libro,
    "ejemplares": m.Ejemplar,
    "carnets": m.Carnet,
    "emisiones-carnet": m.EmisionCarnet,
    "hemeroteca": m.HemerotecaDocumento,
    "consultas": m.HemerotecaConsulta,
}
HIDDEN = {"Foto", "FotoMime", "SancionID", "HemerotecaDocumentoDocumentoID"}
IMAGE_FIELDS = {"ImagenUrl"}


def get_model(resource: str, role: str, write: bool = False):
    if role == "administrador" and resource in ADMIN:
        return ADMIN[resource]
    if role in {"administrador", "bibliotecario"}:
        if resource in STAFF:
            return STAFF[resource]
        if resource == "lectores" and not write:
            return ADMIN[resource]
    if resource not in ADMIN and resource not in STAFF:
        raise HTTPException(404, "Recurso no encontrado.")
    raise HTTPException(403, "No tienes permiso para esta operación.")


def editable(model):
    return [c for c in model.__table__.columns if not c.primary_key and c.name not in HIDDEN | IMAGE_FIELDS]


def schema(model):
    fields = {}
    for column in editable(model):
        field_type = column.type.python_type
        options = {}
        if field_type is str:
            options = {"max_length": getattr(column.type, "length", None) or 4000}
            if not column.nullable:
                options["min_length"] = 1
        fields[column.name] = (
            field_type | None if column.nullable else field_type,
            Field(default=None if column.nullable else ..., **options),
        )
    return create_model(f"Datos{model.__name__}", __config__=ConfigDict(extra="forbid"), **fields)


SCHEMAS: dict[type, type[BaseModel]] = {model: schema(model) for model in (*ADMIN.values(), *STAFF.values())}


def view(row):
    return {c.name: getattr(row, c.name) for c in row.__table__.columns if c.name not in HIDDEN}


def require_row(db, model, key):
    row = db.get(model, key)
    if row is None:
        raise HTTPException(404, "Registro no encontrado.")
    return row


def locked_row(db, model, column, key):
    row = db.scalar(
        select(model).with_hint(model, "WITH (UPDLOCK, HOLDLOCK)", dialect_name="mssql")
        .where(column == key).execution_options(populate_existing=True)
    )
    if row is None:
        raise HTTPException(404, "Registro no encontrado.")
    return row


def commit(db):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "El registro está duplicado o tiene referencias incompatibles.") from None


def validated(db, model, payload, current=None):
    try:
        data = SCHEMAS[model].model_validate(payload).model_dump()
    except ValidationError as error:
        raise HTTPException(422, jsonable_encoder(error.errors(include_context=False))) from None
    if model is m.Libro:
        require_row(db, m.Categoria, data["CategoriaID"])
    if model is m.Ejemplar and (
        data["Estado"] not in {"Disponible", "Baja"} or (current and current.Estado == "Prestado")
    ):
        raise HTTPException(409, "El estado de un ejemplar prestado se gestiona desde circulación.")
    if model is m.HemerotecaConsulta:
        data["HemerotecaDocumentoDocumentoID"] = data["DocumentoID"]
    if model is m.SemestreAcademico and data["FechaFin"] < data["FechaInicio"]:
        raise HTTPException(422, "La fecha final debe ser posterior a la fecha inicial.")
    return data


@router.get("/{recurso}")
def list_rows(
    recurso: str, db: Db, account: CurrentAccount,
    pagina: Annotated[int, Query(ge=1, le=9999)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 20,
):
    model = get_model(recurso, account.rol)
    primary = next(iter(model.__table__.primary_key.columns))
    statement = select(model).order_by(primary).offset((pagina - 1) * limite).limit(limite)
    return {
        "total": db.scalar(select(func.count()).select_from(model)),
        "registros": [view(row) for row in db.scalars(statement)],
    }


@router.get("/{recurso}/{key}")
def get_row(recurso: str, key: int, db: Db, account: CurrentAccount):
    return view(require_row(db, get_model(recurso, account.rol), key))


@router.post("/{recurso}", status_code=201)
def create_row(recurso: str, payload: dict, db: Db, account: CurrentAccount):
    model = get_model(recurso, account.rol, write=True)
    row = model(**validated(db, model, payload))
    db.add(row)
    commit(db)
    return view(row)


@router.put("/{recurso}/{key}")
def update_row(recurso: str, key: int, payload: dict, db: Db, account: CurrentAccount):
    model = get_model(recurso, account.rol, write=True)
    row = locked_row(db, model, next(iter(model.__table__.primary_key.columns)), key)
    for field, value in validated(db, model, payload, row).items():
        setattr(row, field, value)
    commit(db)
    return view(row)


@router.delete("/{recurso}/{key}", status_code=204)
def delete_row(recurso: str, key: int, db: Db, account: CurrentAccount):
    model = get_model(recurso, account.rol, write=True)
    db.delete(require_row(db, model, key))
    commit(db)
