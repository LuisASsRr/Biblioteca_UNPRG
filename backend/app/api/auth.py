from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Annotated, Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from pwdlib import PasswordHash
from sqlalchemy import delete, select, true
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import ROOT, settings
from app.core.db import db_session
from app.models.auth import AlumnoImportado, Credencial, Cuenta
from app.models.biblioteca import Usuario

router = APIRouter(prefix="/auth", tags=["Autenticación"])
Db = Annotated[Session, Depends(db_session)]
Role = Literal["administrador", "bibliotecario", "alumno"]
CookieToken = Annotated[str | None, Cookie(alias="biblioteca_sesion", max_length=128)]
Password = Annotated[str, Field(min_length=12, max_length=128)]
Token = Annotated[str, Field(min_length=40, max_length=128)]
SESSION_AGE = timedelta(hours=8)
PASSWORD_HASH = PasswordHash.recommended()
DUMMY_HASH = PASSWORD_HASH.hash(token_urlsafe())


class EmailInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr


class Login(EmailInput):
    password: Annotated[str, Field(min_length=1, max_length=128)]
    recordar: bool = True


class Registration(EmailInput):
    codigo: Annotated[str, Field(min_length=1, max_length=80)]
    dni: Annotated[str | None, Field(min_length=1, max_length=80)] = None


class TokenInput(BaseModel):
    token: Token


class Reset(TokenInput):
    password: Password


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password_actual: Annotated[str, Field(min_length=1, max_length=128)]
    password_nueva: Password


class AccountView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    rol: Role
    usuario_id: int | None
    personal_id: int | None


def now():
    return datetime.now(UTC).replace(tzinfo=None)


def digest(token: str):
    return sha256(token.encode("utf-8")).digest()


def issue(db: Session, account_id: int, purpose: str, lifetime: timedelta):
    token = token_urlsafe(32)
    db.add(Credencial(digest=digest(token), cuenta_id=account_id, proposito=purpose, vence=now() + lifetime))
    return token


def consume(db: Session, token: str, purpose: str) -> Cuenta:
    filters = (
        Credencial.digest == digest(token), Credencial.proposito == purpose, Credencial.vence > now(),
    )
    account_id = db.scalar(select(Credencial.cuenta_id).where(*filters))
    account = db.scalar(account_lock().where(Cuenta.id == account_id)) if account_id is not None else None
    if account is None or not account.activa or not db.scalar(
        delete(Credencial).where(*filters).returning(Credencial.cuenta_id)
    ):
        raise HTTPException(400, "El enlace es inválido o ha vencido.")
    return account


def account_lock():
    return select(Cuenta).with_hint(Cuenta, "WITH (UPDLOCK, HOLDLOCK)", dialect_name="mssql")


def local_email(email: str, path: str, token: str):
    folder = ROOT / ".local" / "correo"
    folder.mkdir(parents=True, exist_ok=True)
    link = f"{settings().frontend_origin}/{path}?{urlencode({'token': token})}"
    (folder / f"{token_urlsafe(16)}.txt").write_text(f"Para {email}\n\n{link}\n", encoding="utf-8")


def verify_mail_mode():
    if not settings().local_mail:
        raise HTTPException(503, "El correo de la biblioteca aún no está configurado.")


def authenticated(db: Db, biblioteca_sesion: CookieToken = None) -> Cuenta:
    if biblioteca_sesion:
        account = db.scalar(
            select(Cuenta)
            .join(Credencial, Credencial.cuenta_id == Cuenta.id)
            .where(
                Credencial.digest == digest(biblioteca_sesion),
                Credencial.proposito == "sesion",
                Credencial.vence > now(),
                Cuenta.activa == true(),
                Cuenta.verificada == true(),
            )
        )
        if account:
            return account
    raise HTTPException(401, "Inicia sesión para continuar.")


CurrentAccount = Annotated[Cuenta, Depends(authenticated)]


def allow(*roles: Role):
    def check(account: CurrentAccount):
        if account.rol not in roles:
            raise HTTPException(403, "No tienes permiso para esta operación.")
        return account
    return check


@router.post("/activar", status_code=202)
def register(data: Registration, db: Db):
    verify_mail_mode()
    email = data.email.casefold()
    lookup = (
        select(Usuario)
        .join(AlumnoImportado, AlumnoImportado.usuario_id == Usuario.UsuarioID)
        .where(Usuario.CodigoUniversitario == data.codigo.strip(), AlumnoImportado.email == email)
    )
    if data.dni is not None:
        lookup = lookup.where(Usuario.DNI == data.dni.strip())
    reader = db.scalar(lookup)
    result = {"mensaje": "Si los datos coinciden con el padrón, recibirás un enlace de verificación."}
    if not reader:
        return result
    account = db.scalar(select(Cuenta).where(Cuenta.usuario_id == reader.UsuarioID))
    if account and (account.verificada or not account.activa or account.email != email):
        return result
    if not account:
        # El solicitante elige su contraseña después de demostrar que controla el correo.
        account = Cuenta(email=email, usuario_id=reader.UsuarioID, rol="alumno", password_hash=DUMMY_HASH)
        db.add(account)
    try:
        db.flush()
        token = issue(db, account.id, "verificar", timedelta(hours=1))
        db.commit()
    except IntegrityError:
        db.rollback()
        return result
    local_email(email, "verificar-correo", token)
    return result


@router.post("/verificar", status_code=204)
def verify(data: Reset, db: Db):
    account = consume(db, data.token, "verificar")
    if account.verificada:
        raise HTTPException(400, "La cuenta ya fue activada.")
    account.password_hash = PASSWORD_HASH.hash(data.password)
    account.verificada = True
    db.execute(delete(Credencial).where(Credencial.cuenta_id == account.id, Credencial.proposito == "verificar"))
    db.commit()


@router.post("/login", response_model=AccountView)
def login(data: Login, db: Db, response: Response):
    account = db.scalar(account_lock().where(Cuenta.email == data.email.casefold()))
    valid = PASSWORD_HASH.verify(data.password, account.password_hash if account else DUMMY_HASH)
    if not valid or not account or not account.verificada or not account.activa:
        raise HTTPException(401, "El correo o la contraseña son incorrectos.")
    token = issue(db, account.id, "sesion", SESSION_AGE)
    db.commit()
    response.set_cookie(
        "biblioteca_sesion", token, max_age=int(SESSION_AGE.total_seconds()) if data.recordar else None,
        httponly=True, secure=settings().secure_cookies, samesite="strict",
    )
    return account


@router.get("/sesion", response_model=AccountView)
def session(account: CurrentAccount):
    return account


@router.post("/logout", status_code=204)
def logout(db: Db, response: Response, biblioteca_sesion: CookieToken = None):
    if biblioteca_sesion:
        db.execute(delete(Credencial).where(
            Credencial.digest == digest(biblioteca_sesion), Credencial.proposito == "sesion",
        ))
        db.commit()
    response.delete_cookie("biblioteca_sesion", httponly=True, secure=settings().secure_cookies, samesite="strict")


@router.post("/cambiar-contrasena", status_code=204)
def change_password(data: PasswordChange, db: Db, response: Response, account: CurrentAccount):
    locked = db.scalar(account_lock().where(Cuenta.id == account.id).execution_options(populate_existing=True))
    if locked is None or not locked.activa or not locked.verificada:
        raise HTTPException(401, "Inicia sesión para continuar.")
    if not PASSWORD_HASH.verify(data.password_actual, locked.password_hash):
        raise HTTPException(403, "La contraseña actual es incorrecta.")
    if data.password_actual == data.password_nueva:
        raise HTTPException(422, "Elige una contraseña distinta de la actual.")
    locked.password_hash = PASSWORD_HASH.hash(data.password_nueva)
    db.execute(delete(Credencial).where(Credencial.cuenta_id == locked.id))
    db.commit()
    response.delete_cookie("biblioteca_sesion", httponly=True, secure=settings().secure_cookies, samesite="strict")


@router.post("/recuperar", status_code=202)
def recover(data: EmailInput, db: Db):
    verify_mail_mode()
    account = db.scalar(select(Cuenta).where(
        Cuenta.email == data.email.casefold(), Cuenta.verificada == true(), Cuenta.activa == true(),
    ))
    if account:
        token = issue(db, account.id, "restablecer", timedelta(minutes=30))
        db.commit()
        local_email(account.email, "restablecer-contrasena", token)
    return {"mensaje": "Si la cuenta está habilitada, recibirás un enlace de recuperación."}


@router.post("/restablecer", status_code=204)
def reset(data: Reset, db: Db):
    account = consume(db, data.token, "restablecer")
    account.password_hash = PASSWORD_HASH.hash(data.password)
    db.execute(delete(Credencial).where(Credencial.cuenta_id == account.id))
    db.commit()
