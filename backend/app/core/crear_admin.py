from getpass import getpass

from pydantic import EmailStr, TypeAdapter
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import PASSWORD_HASH
from app.core.db import engine
from app.models.auth import Cuenta


def main():
    email = TypeAdapter(EmailStr).validate_python(input("Correo del administrador: ").strip()).casefold()
    password = getpass("Contraseña (12 caracteres como mínimo): ")
    if not 12 <= len(password) <= 128 or password != getpass("Repite la contraseña: "):
        raise SystemExit("Revisa la longitud y la confirmación de contraseña.")
    with Session(engine) as session:
        if session.scalar(select(Cuenta.id).where(Cuenta.rol == "administrador")) is not None:
            raise SystemExit("Ya existe un administrador. Crea las demás cuentas desde la API.")
        session.add(Cuenta(
            email=email, password_hash=PASSWORD_HASH.hash(password),
            rol="administrador", verificada=True, activa=True,
        ))
        session.commit()
    print("Administrador creado.")


if __name__ == "__main__":
    main()
