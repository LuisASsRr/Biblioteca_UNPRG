from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, ConfigDict, Field, ValidationError, create_model
from sqlalchemy import false, func, or_, select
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
HIDDEN = {"Foto", "FotoMime", "HemerotecaDocumentoDocumentoID"}
IMAGE_FIELDS = {"ImagenUrl"}
STAFF_LOOKUPS = {"lectores", "semestres", "tipos-prestamo", "tipos-sancion"}


class CardIssue(BaseModel):
    model_config = ConfigDict(extra="forbid")
    carnet: dict
    emision: dict


class AuthorIds(BaseModel):
    model_config = ConfigDict(extra="forbid")
    autores: Annotated[set[int], Field(max_length=30)]


def get_model(resource: str, role: str, write: bool = False):
    if role == "administrador" and resource in ADMIN:
        return ADMIN[resource]
    if role in {"administrador", "bibliotecario"}:
        if resource in STAFF:
            return STAFF[resource]
        if resource in STAFF_LOOKUPS and not write:
            return ADMIN[resource]
    if resource not in ADMIN and resource not in STAFF:
        raise HTTPException(404, "Recurso no encontrado.")
    raise HTTPException(403, "No tienes permiso para esta operación.")


def editable(model):
    return [c for c in model.__table__.columns if not c.primary_key and c.name not in hidden_fields(model) | IMAGE_FIELDS]


def hidden_fields(model):
    return HIDDEN | {"SancionID"} if model is m.Ejemplar else HIDDEN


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
    hidden = hidden_fields(type(row))
    return {c.name: getattr(row, c.name) for c in row.__table__.columns if c.name not in hidden}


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


def replace_links(db, keys, entity, join, parent_column, parent, related_column):
    rows = db.scalars(select(join).where(parent_column == parent)).all()
    current = {getattr(row, related_column.key): row for row in rows}
    for key in current.keys() - keys:
        db.delete(current[key])
    for key in keys - current.keys():
        require_row(db, entity, key)
        db.add(join(**{parent_column.key: parent, related_column.key: key}))


@router.post("/carnets/emitir", status_code=201)
def issue_card(payload: CardIssue, db: Db, account: CurrentAccount):
    get_model("carnets", account.rol, write=True)
    card = m.Carnet(**validated(db, m.Carnet, payload.carnet))
    db.add(card)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "El carnet ya existe o el lector no es válido.") from None
    emission = m.EmisionCarnet(**validated(db, m.EmisionCarnet, {**payload.emision, "CarnetID": card.CarnetID}))
    db.add(emission)
    commit(db)
    return {"carnet": view(card), "emision": view(emission)}


@router.get("/hemeroteca/{key}/autores")
def find_document_authors(key: int, db: Db, account: CurrentAccount):
    get_model("hemeroteca", account.rol)
    require_row(db, m.HemerotecaDocumento, key)
    link = m.AutorHemerotecaDocumento
    return {"autores": list(db.scalars(select(link.AutoresAutorId).where(link.DocumentosDocumentoID == key)))}


@router.put("/hemeroteca/{key}/autores", status_code=204)
def set_document_authors(key: int, payload: AuthorIds, db: Db, account: CurrentAccount):
    get_model("hemeroteca", account.rol, write=True)
    locked_row(db, m.HemerotecaDocumento, m.HemerotecaDocumento.DocumentoID, key)
    link = m.AutorHemerotecaDocumento
    replace_links(db, payload.autores, m.Autor, link, link.DocumentosDocumentoID, key, link.AutoresAutorId)
    commit(db)


@router.get("/{recurso}")
def list_rows(
    recurso: str, db: Db, account: CurrentAccount,
    pagina: Annotated[int, Query(ge=1, le=9999)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 20,
    q: Annotated[str, Query(max_length=100)] = "",
):
    model = get_model(recurso, account.rol)
    primary = next(iter(model.__table__.primary_key.columns))
    statement = select(model)
    term = q.strip()
    if term:
        fields = [column.contains(term, autoescape=True) for column in editable(model) if column.type.python_type is str]
        if model is m.Libro:
            author_name = func.concat(m.Autor.Nombres, " ", m.Autor.ApellidoPaterno, " ", m.Autor.ApellidoMaterno)
            authored = select(m.AutorLibro.LibrosLibroID).join(m.Autor, m.Autor.AutorId == m.AutorLibro.AutoresAutorId)
            fields.append(m.Libro.LibroID.in_(authored.where(author_name.contains(term, autoescape=True))))
        elif model is m.Ejemplar:
            matches = select(m.Libro.LibroID).where(or_(
                m.Libro.Titulo.contains(term, autoescape=True), m.Libro.ISBN.contains(term, autoescape=True),
            ))
            fields.append(m.Ejemplar.LibroID.in_(matches))
        if term.isascii() and term.isdecimal() and len(term) <= 9:
            fields.append(primary == int(term))
        statement = statement.where(or_(false(), *fields))
    return {
        "total": db.scalar(select(func.count()).select_from(statement.subquery())),
        "registros": [
            view(row) for row in db.scalars(statement.order_by(primary).offset((pagina - 1) * limite).limit(limite))
        ],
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
