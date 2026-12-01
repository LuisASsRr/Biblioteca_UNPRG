from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import case, func, or_, select

from app.api.auth import Db, allow
from app.api.management import commit, replace_links, require_row
from app.models.auth import Cuenta
from app.models.biblioteca import Autor, AutorLibro, Categoria, CategoriaLibro, Ciudad, Editorial, Ejemplar, Libro

router = APIRouter(prefix="/catalogo", tags=["Catálogo"])
Staff = Annotated[Cuenta, Depends(allow("administrador", "bibliotecario"))]


class BookLinks(BaseModel):
    autores: Annotated[set[int], Field(max_length=30)]
    categorias: Annotated[set[int], Field(max_length=30)]


def serialize_book(book: Libro, available: int):
    return {
        "id": book.LibroID,
        "titulo": book.Titulo,
        "isbn": book.ISBN,
        "edicion": book.Edicion,
        "anio": book.AnioImpresion,
        "paginas": book.NumPaginas,
        "portada": book.ImagenUrl,
        "disponibles": available,
        "categoria_id": book.CategoriaID,
    }


availability = (
    select(Ejemplar.LibroID, func.count(Ejemplar.EjemplarID).label("total"))
    .where(Ejemplar.Estado == "Disponible")
    .group_by(Ejemplar.LibroID)
    .subquery()
)
books = select(Libro, func.coalesce(availability.c.total, 0)).outerjoin(
    availability, availability.c.LibroID == Libro.LibroID,
)


@router.get("/filtros")
def filters(db: Db):
    return {
        "categorias": [
            {"id": row.CategoriaID, "nombre": row.NombreCategoria}
            for row in db.scalars(select(Categoria).order_by(Categoria.NombreCategoria))
        ],
        "editoriales": [
            {"id": row.EditorialID, "nombre": row.NombreEditorial}
            for row in db.scalars(select(Editorial).order_by(Editorial.NombreEditorial))
        ],
    }


@router.get("/libros")
def list_books(
    db: Db,
    q: Annotated[str, Query(max_length=100)] = "",
    categoria: Annotated[int | None, Query(gt=0)] = None,
    editorial: Annotated[int | None, Query(gt=0)] = None,
    disponibles: bool = False,
    pagina: Annotated[int, Query(ge=1, le=9999)] = 1,
    limite: Annotated[int, Query(ge=1, le=100)] = 20,
    orden: Literal["relevancia", "titulo", "recientes"] = "relevancia",
):
    statement = books
    term = q.strip()
    if term:
        authors = (
            select(AutorLibro.LibrosLibroID)
            .join(Autor, Autor.AutorId == AutorLibro.AutoresAutorId)
            .where(
                func.concat(Autor.Nombres, " ", Autor.ApellidoPaterno, " ", Autor.ApellidoMaterno)
                .contains(term, autoescape=True)
            )
        )
        statement = statement.where(or_(
            Libro.Titulo.contains(term, autoescape=True),
            Libro.ISBN.contains(term, autoescape=True),
            Libro.LibroID.in_(authors),
        ))
    if categoria:
        extras = select(CategoriaLibro.LibrosLibroID).where(CategoriaLibro.CategoriasCategoriaID == categoria)
        statement = statement.where(or_(Libro.CategoriaID == categoria, Libro.LibroID.in_(extras)))
    if editorial:
        statement = statement.where(Libro.EditorialID == editorial)
    if disponibles:
        statement = statement.where(availability.c.total > 0)
    count = db.scalar(select(func.count()).select_from(statement.subquery()))
    order = [Libro.Titulo, Libro.LibroID]
    if orden == "recientes":
        order = [Libro.AnioImpresion.desc(), *order]
    elif orden == "relevancia" and term:
        order = [case((Libro.Titulo.startswith(term, autoescape=True), 0), else_=1), *order]
    rows = db.execute(statement.order_by(*order).offset((pagina - 1) * limite).limit(limite))
    return {"total": count, "pagina": pagina, "libros": [serialize_book(book, total) for book, total in rows]}


@router.get("/libros/{libro_id}")
def book_detail(libro_id: int, db: Db):
    row = db.execute(books.where(Libro.LibroID == libro_id)).first()
    if row is None:
        raise HTTPException(404, "Libro no encontrado.")
    book, available = row
    authors = db.scalars(
        select(Autor)
        .join(AutorLibro, AutorLibro.AutoresAutorId == Autor.AutorId)
        .where(AutorLibro.LibrosLibroID == libro_id)
        .order_by(Autor.ApellidoPaterno, Autor.AutorId)
    ).all()
    exemplars = db.scalars(select(Ejemplar).where(Ejemplar.LibroID == libro_id).order_by(Ejemplar.EjemplarID)).all()
    editorial = db.get(Editorial, book.EditorialID)
    city = db.get(Ciudad, book.CiudadID)
    category = db.get(Categoria, book.CategoriaID)
    return {
        **serialize_book(book, available),
        "editorial": editorial.NombreEditorial if editorial else None,
        "ciudad": city.NombreCiudad if city else None,
        "categoria": category.NombreCategoria if category else None,
        "traduccion": book.EsTraduccion,
        "dewey": book.ClasificacionDewey,
        "estanteria": book.NumEstanteria,
        "ejemplares": [{"codigo": item.CodigoEjemplar, "estado": item.Estado} for item in exemplars],
        "autores": [
            " ".join((author.Nombres, author.ApellidoPaterno, author.ApellidoMaterno))
            for author in authors
        ],
    }


@router.put("/libros/{libro_id}/relaciones", status_code=204)
def set_book_links(libro_id: int, data: BookLinks, db: Db, account: Staff):
    lock = select(Libro).with_hint(Libro, "WITH (UPDLOCK, HOLDLOCK)", dialect_name="mssql")
    if db.scalar(lock.where(Libro.LibroID == libro_id)) is None:
        raise HTTPException(404, "Libro no encontrado.")
    for keys, entity, join, key_column in [
        (data.autores, Autor, AutorLibro, AutorLibro.AutoresAutorId),
        (data.categorias, Categoria, CategoriaLibro, CategoriaLibro.CategoriasCategoriaID),
    ]:
        replace_links(db, keys, entity, join, join.LibrosLibroID, libro_id, key_column)
    commit(db)


@router.get("/libros/{libro_id}/relaciones")
def get_book_links(libro_id: int, db: Db, account: Staff):
    require_row(db, Libro, libro_id)
    authors = db.scalars(select(AutorLibro.AutoresAutorId).where(AutorLibro.LibrosLibroID == libro_id)).all()
    categories = db.scalars(select(CategoriaLibro.CategoriasCategoriaID).where(CategoriaLibro.LibrosLibroID == libro_id)).all()
    return {"autores": authors, "categorias": categories}
