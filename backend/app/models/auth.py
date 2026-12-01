from datetime import datetime

from sqlalchemy import ForeignKey, Identity, Index, LargeBinary, text
from sqlalchemy.dialects.mssql import DATETIME2, NVARCHAR
from sqlalchemy.orm import Mapped, mapped_column

from app.models.biblioteca import Base


class Cuenta(Base):
    __tablename__ = "Cuentas"
    __table_args__ = (
        Index("UX_Cuentas_Usuario", "usuario_id", unique=True, mssql_where=text("usuario_id IS NOT NULL")),
        Index("UX_Cuentas_Personal", "personal_id", unique=True, mssql_where=text("personal_id IS NOT NULL")),
    )

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    email: Mapped[str] = mapped_column(NVARCHAR(254), unique=True)
    password_hash: Mapped[str] = mapped_column(NVARCHAR(255))
    rol: Mapped[str] = mapped_column(NVARCHAR(20))
    usuario_id: Mapped[int | None] = mapped_column(ForeignKey("Usuarios.UsuarioID"))
    personal_id: Mapped[int | None] = mapped_column(ForeignKey("Personales.PersonalID"))
    verificada: Mapped[bool] = mapped_column(default=False)
    activa: Mapped[bool] = mapped_column(default=True)


class AlumnoImportado(Base):
    __tablename__ = "AlumnosImportados"

    usuario_id: Mapped[int] = mapped_column(ForeignKey("Usuarios.UsuarioID"), primary_key=True, autoincrement=False)
    email: Mapped[str] = mapped_column(NVARCHAR(254), unique=True)
    semestre_id: Mapped[int | None] = mapped_column(ForeignKey("SemestreAcademicos.SemestreID", name="FK_AlumnosImportados_Semestre"))


class Credencial(Base):
    __tablename__ = "Credenciales"
    __table_args__ = (Index("IX_Credenciales_cuenta_id", "cuenta_id"),)

    digest: Mapped[bytes] = mapped_column(LargeBinary(32), primary_key=True)
    cuenta_id: Mapped[int] = mapped_column(ForeignKey("Cuentas.id", ondelete="CASCADE"))
    proposito: Mapped[str] = mapped_column(NVARCHAR(20))
    vence: Mapped[datetime] = mapped_column(DATETIME2)
