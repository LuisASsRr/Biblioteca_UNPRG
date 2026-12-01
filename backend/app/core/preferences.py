from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.biblioteca import ConfiguracionBiblioteca

LIMA_TO_UTC = timedelta(hours=5)


def library_day(timestamp: datetime):
    return (timestamp - LIMA_TO_UTC).date()


def preferences(db: Session) -> ConfiguracionBiblioteca:
    row = db.get(ConfiguracionBiblioteca, 1)
    if row is not None:
        return row
    return ConfiguracionBiblioteca(
        id=1, nombre="Biblioteca Central",
        horas_reserva=settings().reservation_hours, max_renovaciones=settings().max_renewals,
    )
