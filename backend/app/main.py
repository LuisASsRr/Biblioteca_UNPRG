from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.db import engine
from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.catalog import router as catalog_router
from app.api.circulation import router as circulation_router
from app.api.images import router as images_router
from app.api.management import router as management_router
from app.api.profile import router as profile_router

app = FastAPI(title="Biblioteca UNPRG", version="0.1.0")


def frontend_origins(origin: str) -> list[str]:
    url = urlsplit(origin)
    if url.hostname not in {"localhost", "127.0.0.1"}:
        return [origin]
    port = f":{url.port}" if url.port is not None else ""
    return [f"{url.scheme}://{host}{port}" for host in ("localhost", "127.0.0.1")]


origins = frontend_origins(settings().frontend_origin)
app.include_router(auth_router, prefix="/api")
app.include_router(admin_router, prefix="/api")
app.include_router(catalog_router, prefix="/api")
app.include_router(circulation_router, prefix="/api")
app.include_router(images_router, prefix="/api")
app.include_router(management_router, prefix="/api")
app.include_router(profile_router, prefix="/api")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def protect_origin(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        allowed = {*origins, str(request.base_url).rstrip("/")}
        if origin and origin not in allowed:
            return JSONResponse({"detail": "Origen no autorizado."}, status_code=403)
    return await call_next(request)


@app.get("/api/health")
def health():
    return {"estado": "ok"}


@app.get("/api/ready")
def ready():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT TOP (1) LibroID FROM dbo.Libros"))
    except SQLAlchemyError:
        return JSONResponse({"estado": "base de datos no disponible"}, status_code=503)
    return {"estado": "ok"}
