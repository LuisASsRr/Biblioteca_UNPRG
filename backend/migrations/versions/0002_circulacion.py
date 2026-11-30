"""Permite incorporar ejemplares y prestar sin reserva previa."""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("Ejemplares", "SancionID", existing_type=sa.Integer(), nullable=True)
    op.drop_index("IX_Prestamos_ReservaID", table_name="Prestamos")
    op.alter_column("Prestamos", "ReservaID", existing_type=sa.Integer(), nullable=True)
    op.create_index(
        "IX_Prestamos_ReservaID", "Prestamos", ["ReservaID"], unique=True,
        mssql_where=sa.text("[ReservaID] IS NOT NULL"),
    )


def downgrade():
    raise RuntimeError("Los registros nuevos admiten ejemplares y préstamos sin vínculos previos.")
