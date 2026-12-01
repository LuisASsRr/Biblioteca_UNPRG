"""Añade preferencias institucionales, periodo de importación y notas de devolución."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.mssql import NVARCHAR

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "ConfiguracionBiblioteca",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=False),
        sa.Column("nombre", NVARCHAR(150), nullable=False),
        sa.Column("correo_soporte", NVARCHAR(254)),
        sa.Column("horario", NVARCHAR(200)),
        sa.Column("horas_reserva", sa.Integer(), nullable=False),
        sa.Column("max_renovaciones", sa.Integer(), nullable=False),
    )
    op.add_column("AlumnosImportados", sa.Column("semestre_id", sa.Integer(), nullable=True))
    op.create_foreign_key("FK_AlumnosImportados_Semestre", "AlumnosImportados", "SemestreAcademicos", ["semestre_id"], ["SemestreID"])
    op.add_column("Prestamos", sa.Column("ObservacionesDevolucion", NVARCHAR(1000), nullable=True))


def downgrade():
    raise RuntimeError("La revisión conserva configuraciones y registros operativos nuevos.")
