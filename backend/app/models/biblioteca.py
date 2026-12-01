from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, ForeignKey, Identity, Index, Integer, LargeBinary, Numeric, text
from sqlalchemy.dialects.mssql import DATETIME2, NVARCHAR
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class ConfiguracionBiblioteca(Base):
    __tablename__ = "ConfiguracionBiblioteca"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    nombre: Mapped[str] = mapped_column(NVARCHAR(150))
    correo_soporte: Mapped[str | None] = mapped_column(NVARCHAR(254))
    horario: Mapped[str | None] = mapped_column(NVARCHAR(200))
    horas_reserva: Mapped[int] = mapped_column(Integer)
    max_renovaciones: Mapped[int] = mapped_column(Integer)


class AutorHemerotecaDocumento(Base):
    __tablename__ = "HemerotecaAutores"
    __table_args__ = (
        Index("IX_HemerotecaAutores_DocumentosDocumentoID", "DocumentosDocumentoID"),
    )

    AutoresAutorId: Mapped[int] = mapped_column(Integer, ForeignKey("Autores.AutorId", name="FK_HemerotecaAutores_Autores_AutoresAutorId"), primary_key=True, autoincrement=False)
    DocumentosDocumentoID: Mapped[int] = mapped_column(Integer, ForeignKey("HemerotecaDocumentos.DocumentoID", name="FK_HemerotecaAutores_HemerotecaDocumentos_DocumentosDocumentoID"), primary_key=True, autoincrement=False)


class AutorLibro(Base):
    __tablename__ = "LibroAutores"
    __table_args__ = (
        Index("IX_LibroAutores_LibrosLibroID", "LibrosLibroID"),
    )

    AutoresAutorId: Mapped[int] = mapped_column(Integer, ForeignKey("Autores.AutorId", name="FK_LibroAutores_Autores_AutoresAutorId"), primary_key=True, autoincrement=False)
    LibrosLibroID: Mapped[int] = mapped_column(Integer, ForeignKey("Libros.LibroID", name="FK_LibroAutores_Libros_LibrosLibroID"), primary_key=True, autoincrement=False)


class CategoriaLibro(Base):
    __tablename__ = "CategoriaLibro"
    __table_args__ = (
        Index("IX_CategoriaLibro_LibrosLibroID", "LibrosLibroID"),
    )

    CategoriasCategoriaID: Mapped[int] = mapped_column(Integer, ForeignKey("Categorias.CategoriaID", name="FK_CategoriaLibro_Categorias_CategoriasCategoriaID"), primary_key=True, autoincrement=False)
    LibrosLibroID: Mapped[int] = mapped_column(Integer, ForeignKey("Libros.LibroID", name="FK_CategoriaLibro_Libros_LibrosLibroID"), primary_key=True, autoincrement=False)


class Autor(Base):
    __tablename__ = "Autores"

    AutorId: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    ApellidoMaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    ApellidoPaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    Nombres: Mapped[str] = mapped_column(NVARCHAR(None))


class Carnet(Base):
    __tablename__ = "Carnets"
    __table_args__ = (
        Index("IX_Carnets_UsuarioID", "UsuarioID", unique=True),
    )

    CarnetID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    CodigoCarnet: Mapped[str] = mapped_column(NVARCHAR(None))
    Estado: Mapped[str] = mapped_column(NVARCHAR(None))
    UsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("Usuarios.UsuarioID", name="FK_Carnets_Usuarios_UsuarioID"))


class Categoria(Base):
    __tablename__ = "Categorias"

    CategoriaID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    NombreCategoria: Mapped[str] = mapped_column(NVARCHAR(None))


class Ciudad(Base):
    __tablename__ = "Ciudades"

    CiudadID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    NombreCiudad: Mapped[str] = mapped_column(NVARCHAR(None))


class Editorial(Base):
    __tablename__ = "Editoriales"

    EditorialID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    NombreEditorial: Mapped[str] = mapped_column(NVARCHAR(None))


class Ejemplar(Base):
    __tablename__ = "Ejemplares"
    __table_args__ = (
        Index("IX_Ejemplares_LibroID", "LibroID"),
        Index("IX_Ejemplares_SancionID", "SancionID"),
    )

    EjemplarID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    CodigoEjemplar: Mapped[str] = mapped_column(NVARCHAR(None))
    Estado: Mapped[str] = mapped_column(NVARCHAR(None))
    LibroID: Mapped[int] = mapped_column(Integer, ForeignKey("Libros.LibroID", name="FK_Ejemplares_Libros_LibroID"))
    SancionID: Mapped[int | None] = mapped_column(Integer, ForeignKey("Sanciones.SancionID", name="FK_Ejemplares_Sanciones_SancionID", ondelete="CASCADE"))
    TipoAdquisicion: Mapped[str] = mapped_column(NVARCHAR(None))


class EmisionCarnet(Base):
    __tablename__ = "EmisionCarnets"
    __table_args__ = (
        Index("IX_EmisionCarnets_CarnetID", "CarnetID"),
    )

    EmisionCarnetID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    CarnetID: Mapped[int] = mapped_column(Integer, ForeignKey("Carnets.CarnetID", name="FK_EmisionCarnets_Carnets_CarnetID"))
    Estado: Mapped[bool] = mapped_column(Boolean)
    FechaEmision: Mapped[datetime] = mapped_column(DATETIME2)
    Motivo: Mapped[str] = mapped_column(NVARCHAR(None))
    NumeroVoucher: Mapped[str] = mapped_column(NVARCHAR(None))
    TipoEmision: Mapped[str] = mapped_column(NVARCHAR(None))


class EscuelaProfesional(Base):
    __tablename__ = "EscuelaProfesionals"
    __table_args__ = (
        Index("IX_EscuelaProfesionals_FacultadID", "FacultadID"),
    )

    EscuelaID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    AcronimoEscuela: Mapped[str] = mapped_column(NVARCHAR(None))
    FacultadID: Mapped[int] = mapped_column(Integer, ForeignKey("Facultads.FacultadId", name="FK_EscuelaProfesionals_Facultads_FacultadID"))
    Nombre: Mapped[str] = mapped_column(NVARCHAR(None))


class Facultad(Base):
    __tablename__ = "Facultads"

    FacultadId: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    AcronimoFacultad: Mapped[str] = mapped_column(NVARCHAR(None))
    Nombre: Mapped[str] = mapped_column(NVARCHAR(None))


class HemerotecaConsulta(Base):
    __tablename__ = "HemerotecaConsultas"
    __table_args__ = (
        Index("IX_HemerotecaConsultas_HemerotecaDocumentoDocumentoID", "HemerotecaDocumentoDocumentoID"),
        Index("IX_HemerotecaConsultas_PersonalID", "PersonalID"),
        Index("IX_HemerotecaConsultas_UsuarioID", "UsuarioID"),
    )

    ConsultaID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    DocumentoID: Mapped[int] = mapped_column(Integer)
    Fecha: Mapped[datetime] = mapped_column(DATETIME2)
    HemerotecaDocumentoDocumentoID: Mapped[int] = mapped_column(Integer, ForeignKey("HemerotecaDocumentos.DocumentoID", name="FK_HemerotecaConsultas_HemerotecaDocumentos_HemerotecaDocumentoDocumentoID"))
    PersonalID: Mapped[int] = mapped_column(Integer, ForeignKey("Personales.PersonalID", name="FK_HemerotecaConsultas_Personales_PersonalID"))
    UsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("Usuarios.UsuarioID", name="FK_HemerotecaConsultas_Usuarios_UsuarioID"))


class HemerotecaDocumento(Base):
    __tablename__ = "HemerotecaDocumentos"

    DocumentoID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    Codigo: Mapped[str | None] = mapped_column(NVARCHAR(None))
    Estado: Mapped[str] = mapped_column(NVARCHAR(None))
    TipoDocumento: Mapped[str] = mapped_column(NVARCHAR(None))
    Titulo: Mapped[str] = mapped_column(NVARCHAR(None))


class Libro(Base):
    __tablename__ = "Libros"
    __table_args__ = (
        Index("IX_Libros_CiudadID", "CiudadID"),
        Index("IX_Libros_EditorialID", "EditorialID"),
    )

    LibroID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    AnioImpresion: Mapped[int] = mapped_column(Integer)
    CategoriaID: Mapped[int] = mapped_column(Integer)
    CiudadID: Mapped[int] = mapped_column(Integer, ForeignKey("Ciudades.CiudadID", name="FK_Libros_Ciudades_CiudadID"))
    ClasificacionDewey: Mapped[str] = mapped_column(NVARCHAR(None))
    Edicion: Mapped[str] = mapped_column(NVARCHAR(None))
    EditorialID: Mapped[int] = mapped_column(Integer, ForeignKey("Editoriales.EditorialID", name="FK_Libros_Editoriales_EditorialID"))
    EsTraduccion: Mapped[bool] = mapped_column(Boolean)
    ISBN: Mapped[str | None] = mapped_column(NVARCHAR(None))
    ImagenUrl: Mapped[str | None] = mapped_column(NVARCHAR(None))
    NumEstanteria: Mapped[int] = mapped_column(Integer)
    NumPaginas: Mapped[int] = mapped_column(Integer)
    Titulo: Mapped[str] = mapped_column(NVARCHAR(None))


class Personal(Base):
    __tablename__ = "Personales"

    PersonalID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    ApellidoMaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    ApellidoPaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    AreaTrabajo: Mapped[str] = mapped_column(NVARCHAR(None))
    EstadoPer: Mapped[str] = mapped_column(NVARCHAR(None))
    Nombres: Mapped[str] = mapped_column(NVARCHAR(None))
    Turno: Mapped[str] = mapped_column(NVARCHAR(None))
    Foto: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    FotoMime: Mapped[str | None] = mapped_column(NVARCHAR(32))


class Prestamo(Base):
    __tablename__ = "Prestamos"
    __table_args__ = (
        Index("IX_Prestamos_EjemplarID", "EjemplarID"),
        Index("IX_Prestamos_PersonalID", "PersonalID"),
        Index("IX_Prestamos_ReservaID", "ReservaID", unique=True, mssql_where=text("[ReservaID] IS NOT NULL")),
        Index("IX_Prestamos_SemestreAcademicoSemestreID", "SemestreAcademicoSemestreID"),
        Index("IX_Prestamos_TipoPrestamoID", "TipoPrestamoID"),
        Index("IX_Prestamos_UsuarioID", "UsuarioID"),
    )

    PrestamoID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    EjemplarID: Mapped[int] = mapped_column(Integer, ForeignKey("Ejemplares.EjemplarID", name="FK_Prestamos_Ejemplares_EjemplarID"))
    EstadoPrestamo: Mapped[str] = mapped_column(NVARCHAR(None))
    FechaDevolucionPrevista: Mapped[datetime] = mapped_column(DATETIME2)
    FechaDevolucionReal: Mapped[datetime | None] = mapped_column(DATETIME2)
    FechaPrestamo: Mapped[datetime] = mapped_column(DATETIME2)
    ObservacionesDevolucion: Mapped[str | None] = mapped_column(NVARCHAR(1000))
    PersonalID: Mapped[int] = mapped_column(Integer, ForeignKey("Personales.PersonalID", name="FK_Prestamos_Personales_PersonalID"))
    ReservaID: Mapped[int | None] = mapped_column(Integer, ForeignKey("Reservas.ReservaID", name="FK_Prestamos_Reservas_ReservaID"))
    SemestreAcademicoSemestreID: Mapped[int] = mapped_column(Integer, ForeignKey("SemestreAcademicos.SemestreID", name="FK_Prestamos_SemestreAcademicos_SemestreAcademicoSemestreID"))
    SemestreID: Mapped[int] = mapped_column(Integer)
    TipoPrestamoID: Mapped[int] = mapped_column(Integer, ForeignKey("TipoPrestamo.TipoPrestamoID", name="FK_Prestamos_TipoPrestamo_TipoPrestamoID"))
    UsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("Usuarios.UsuarioID", name="FK_Prestamos_Usuarios_UsuarioID"))


class RenovacionPrestamo(Base):
    __tablename__ = "RenovacionPrestamos"
    __table_args__ = (
        Index("IX_RenovacionPrestamos_PrestamoID", "PrestamoID"),
    )

    RenovacionPrestamoID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    FechaDevolucionAnterior: Mapped[datetime] = mapped_column(DATETIME2)
    FechaDevolucionNueva: Mapped[datetime] = mapped_column(DATETIME2)
    FechaRenovacion: Mapped[datetime] = mapped_column(DATETIME2)
    PrestamoID: Mapped[int] = mapped_column(Integer, ForeignKey("Prestamos.PrestamoID", name="FK_RenovacionPrestamos_Prestamos_PrestamoID"))


class Reserva(Base):
    __tablename__ = "Reservas"
    __table_args__ = (
        Index("IX_Reservas_LibroID", "LibroID"),
        Index("IX_Reservas_PersonalID", "PersonalID"),
        Index("IX_Reservas_UsuarioID", "UsuarioID"),
    )

    ReservaID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    EstadoReserva: Mapped[str] = mapped_column(NVARCHAR(None))
    FechaReserva: Mapped[datetime] = mapped_column(DATETIME2)
    FechaVencimiento: Mapped[datetime] = mapped_column(DATETIME2)
    LibroID: Mapped[int] = mapped_column(Integer, ForeignKey("Libros.LibroID", name="FK_Reservas_Libros_LibroID"))
    PersonalID: Mapped[int | None] = mapped_column(Integer, ForeignKey("Personales.PersonalID", name="FK_Reservas_Personales_PersonalID"))
    UsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("Usuarios.UsuarioID", name="FK_Reservas_Usuarios_UsuarioID"))


class Sancion(Base):
    __tablename__ = "Sanciones"
    __table_args__ = (
        Index("IX_Sanciones_EjemplarReposicionID", "EjemplarReposicionID"),
        Index("IX_Sanciones_PersonalID", "PersonalID"),
        Index("IX_Sanciones_PrestamoID", "PrestamoID"),
        Index("IX_Sanciones_TipoSancionID", "TipoSancionID"),
        Index("IX_Sanciones_UsuarioID", "UsuarioID"),
    )

    SancionID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    Descripcion: Mapped[str] = mapped_column(NVARCHAR(None))
    EjemplarReposicionID: Mapped[int | None] = mapped_column(Integer, ForeignKey("Ejemplares.EjemplarID", name="FK_Sanciones_Ejemplares_EjemplarReposicionID"))
    EstadoIncidencia: Mapped[str] = mapped_column(NVARCHAR(None))
    EstadoPago: Mapped[str] = mapped_column(NVARCHAR(None))
    FechaReporte: Mapped[datetime] = mapped_column(DATETIME2)
    FechaResolucion: Mapped[datetime | None] = mapped_column(DATETIME2)
    MontoMulta: Mapped[Decimal] = mapped_column(Numeric(18, 2))
    PersonalID: Mapped[int] = mapped_column(Integer, ForeignKey("Personales.PersonalID", name="FK_Sanciones_Personales_PersonalID"))
    PrestamoID: Mapped[int | None] = mapped_column(Integer, ForeignKey("Prestamos.PrestamoID", name="FK_Sanciones_Prestamos_PrestamoID"))
    TipoSancionID: Mapped[int] = mapped_column(Integer, ForeignKey("TipoSancions.TipoSancionID", name="FK_Sanciones_TipoSancions_TipoSancionID"))
    UsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("Usuarios.UsuarioID", name="FK_Sanciones_Usuarios_UsuarioID"))


class SemestreAcademico(Base):
    __tablename__ = "SemestreAcademicos"

    SemestreID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    Codigo: Mapped[str] = mapped_column(NVARCHAR(None))
    EstaCancelado: Mapped[bool] = mapped_column(Boolean)
    FechaFin: Mapped[datetime] = mapped_column(DATETIME2)
    FechaInicio: Mapped[datetime] = mapped_column(DATETIME2)


class TipoPrestamo(Base):
    __tablename__ = "TipoPrestamo"

    TipoPrestamoID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    DuracionHoras: Mapped[int | None] = mapped_column(Integer)
    Nombre: Mapped[str] = mapped_column(NVARCHAR(None))


class TipoSancion(Base):
    __tablename__ = "TipoSancions"

    TipoSancionID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    Descripcion: Mapped[str] = mapped_column(NVARCHAR(None))
    MontoSancion: Mapped[Decimal] = mapped_column(Numeric(18, 2))
    Nombre: Mapped[str] = mapped_column(NVARCHAR(None))


class TipoUsuario(Base):
    __tablename__ = "TipoUsuarios"

    TipoUsuarioID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    NombreTipo: Mapped[str] = mapped_column(NVARCHAR(None))


class Usuario(Base):
    __tablename__ = "Usuarios"
    __table_args__ = (
        Index("IX_Usuarios_CodigoUniversitario", "CodigoUniversitario", unique=True, mssql_where=text("[CodigoUniversitario] IS NOT NULL")),
        Index("IX_Usuarios_DNI", "DNI", unique=True),
        Index("IX_Usuarios_EscuelaID", "EscuelaID"),
        Index("IX_Usuarios_TipoUsuarioID", "TipoUsuarioID"),
    )

    UsuarioID: Mapped[int] = mapped_column(Integer, Identity(), primary_key=True)
    ApellidoMaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    ApellidoPaterno: Mapped[str] = mapped_column(NVARCHAR(None))
    Celular: Mapped[str | None] = mapped_column(NVARCHAR(None))
    CodigoUniversitario: Mapped[str | None] = mapped_column(NVARCHAR(450))
    DNI: Mapped[str] = mapped_column(NVARCHAR(450))
    Direccion: Mapped[str | None] = mapped_column(NVARCHAR(None))
    EscuelaID: Mapped[int | None] = mapped_column(Integer, ForeignKey("EscuelaProfesionals.EscuelaID", name="FK_Usuarios_EscuelaProfesionals_EscuelaID"))
    Estado: Mapped[str | None] = mapped_column(NVARCHAR(None))
    Nombres: Mapped[str] = mapped_column(NVARCHAR(None))
    TipoUsuarioID: Mapped[int] = mapped_column(Integer, ForeignKey("TipoUsuarios.TipoUsuarioID", name="FK_Usuarios_TipoUsuarios_TipoUsuarioID"))
    Foto: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True)
    FotoMime: Mapped[str | None] = mapped_column(NVARCHAR(32))
