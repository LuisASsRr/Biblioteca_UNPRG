from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

from app.api.auth import CurrentAccount, Db, allow
from app.api.management import commit, require_row
from app.core.config import ROOT
from app.models.auth import Cuenta
from app.models.biblioteca import Libro, Personal, Usuario

router = APIRouter(prefix="/imagenes", tags=["Imágenes"])
CatalogStaff = Annotated[Cuenta, Depends(allow("administrador", "bibliotecario"))]
PhotoKind = Literal["lectores", "personal"]
COVERS = ROOT / ".local" / "portadas"
FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
MAX_UPLOAD = 5 * 1024 * 1024


def normalize(data: bytearray, expected: str):
    try:
        with Image.open(BytesIO(data), formats=[expected]) as image:
            if image.width * image.height > 12_000_000 or getattr(image, "is_animated", False):
                raise HTTPException(422, "La imagen debe ser estática y tener hasta 12 megapíxeles.")
            frame = ImageOps.exif_transpose(image).convert("RGB")
            frame.thumbnail((1400, 1400))
            clean = Image.new("RGB", frame.size)
            clean.paste(frame)
            output = BytesIO()
            clean.save(output, "JPEG", quality=85, optimize=True)
            return output.getvalue()
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "El archivo no contiene una imagen válida.") from None


async def validated_image(request: Request):
    mime = request.headers.get("content-type", "").partition(";")[0].lower()
    expected = FORMATS.get(mime)
    if not expected:
        raise HTTPException(415, "Envía una imagen JPEG, PNG o WebP.")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_UPLOAD:
            raise HTTPException(413, "El tamaño máximo es de 5 MB.")
        data.extend(chunk)
    return await run_in_threadpool(normalize, data, expected)


Upload = Annotated[bytes, Depends(validated_image)]


def target(db, account, grupo: PhotoKind, key: int):
    owner = account.usuario_id if grupo == "lectores" else account.personal_id
    if account.rol != "administrador" and owner != key:
        raise HTTPException(403, "No tienes permiso para acceder a esta fotografía.")
    return require_row(db, Usuario if grupo == "lectores" else Personal, key)


@router.get("/fotos/{grupo}/{key}")
def photo(grupo: PhotoKind, key: int, db: Db, account: CurrentAccount):
    row = target(db, account, grupo, key)
    if row.Foto is None:
        raise HTTPException(404, "Fotografía no disponible.")
    return Response(
        row.Foto, media_type="image/jpeg",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.put("/fotos/{grupo}/{key}", status_code=204)
def upload_photo(grupo: PhotoKind, key: int, db: Db, account: CurrentAccount, upload: Upload):
    row = target(db, account, grupo, key)
    row.Foto = upload
    row.FotoMime = "image/jpeg"
    commit(db)


@router.put("/portadas/{key}")
def upload_cover(key: int, db: Db, account: CatalogStaff, upload: Upload):
    row = require_row(db, Libro, key)
    digest = sha256(upload).hexdigest()
    COVERS.mkdir(parents=True, exist_ok=True)
    target_file = COVERS / f"{digest}.jpg"
    if not target_file.exists():
        with NamedTemporaryFile(dir=COVERS, delete=False) as temp:
            temp.write(upload)
        temporary = Path(temp.name)
        try:
            temporary.replace(target_file)
        finally:
            temporary.unlink(missing_ok=True)
    row.ImagenUrl = f"/api/imagenes/portadas/{key}/{digest}"
    commit(db)
    return {"portada": row.ImagenUrl}


@router.get("/portadas/{key}/{digest}")
def cover(key: int, digest: str, db: Db):
    row = require_row(db, Libro, key)
    if len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest):
        raise HTTPException(404, "Portada no disponible.")
    path = COVERS / f"{digest}.jpg"
    if row.ImagenUrl != f"/api/imagenes/portadas/{key}/{digest}" or not path.is_file():
        raise HTTPException(404, "Portada no disponible.")
    return FileResponse(path, media_type="image/jpeg", headers={"X-Content-Type-Options": "nosniff"})
