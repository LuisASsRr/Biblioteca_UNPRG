import os
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy.orm import Session

from app.api.auth import PASSWORD_HASH, now
from app.core.db import db_session, engine
from app.main import app
from app.models.auth import Cuenta
from app.models.biblioteca import Personal


def test_api_health_and_protection():
    client = TestClient(app)
    assert client.get("/api/health").json() == {"estado": "ok"}
    assert client.get("/api/auth/sesion").status_code == 401
    assert client.get("/api/gestion/personal").status_code == 401
    assert client.post("/api/auth/logout", headers={"origin": "https://example.org"}).status_code == 403
    assert client.post("/api/auth/activar", json={
        "email": "lector@example.com", "codigo": "12345", "rol": "administrador",
    }).status_code == 422


def test_validacion_de_portadas():
    from app.api.images import normalize

    source = BytesIO()
    Image.new("RGBA", (1600, 800), (255, 200, 10, 128)).save(source, "PNG")
    clean = normalize(bytearray(source.getvalue()), "PNG")
    with Image.open(BytesIO(clean)) as image:
        assert image.format == "JPEG"
        assert image.size == (1400, 700)
        assert not image.getexif()
    with pytest.raises(HTTPException) as invalid:
        normalize(bytearray(source.getvalue()), "JPEG")
    assert invalid.value.status_code == 422


@pytest.mark.skipif(os.getenv("BIBLIOTECA_TEST_SQL") != "1", reason="Requiere SQL Server local")
def test_operacion_biblioteca(monkeypatch, tmp_path: Path):
    import app.api.auth as auth
    import app.api.images as images

    monkeypatch.setattr(auth, "ROOT", tmp_path)
    monkeypatch.setattr(images, "COVERS", tmp_path / "portadas")
    suffix = uuid4().hex[:12]
    email = f"alumno-{suffix}@example.com"
    password = "Ejemplo de prueba 997!"
    admin_email = f"admin-{suffix}@example.com"
    client = TestClient(app)
    student = TestClient(app)
    with engine.connect() as connection, connection.begin() as outer:
        def transaction_session():
            with Session(connection, join_transaction_mode="rollback_only") as db:
                yield db

        app.dependency_overrides[db_session] = transaction_session
        try:
            with Session(connection, join_transaction_mode="rollback_only") as db:
                employee = Personal(
                    Nombres="Personal", ApellidoPaterno="Ficticio", ApellidoMaterno="Prueba",
                    AreaTrabajo="Biblioteca", Turno="Mañana", EstadoPer="Activo",
                )
                db.add(employee)
                db.flush()
                db.add(Cuenta(
                    email=admin_email, password_hash=PASSWORD_HASH.hash(password),
                    rol="administrador", verificada=True, activa=True, personal_id=employee.PersonalID,
                ))
                db.commit()

            def post(api, path, payload, code):
                response = api.post(f"/api/{path}", json=payload)
                assert response.status_code == code, response.text
                return response.json() if response.content else None

            def create(resource, payload):
                return post(client, f"gestion/{resource}", payload, 201)

            def mail_token():
                folder = tmp_path / ".local" / "correo"
                message, = list(folder.glob("*.txt"))
                link = message.read_text(encoding="utf-8").splitlines()[-1]
                message.unlink()
                return parse_qs(urlsplit(link).query)["token"][0]

            assert client.get("/api/ready").status_code == 200
            post(client, "auth/login", {"email": admin_email, "password": password}, 200)
            reader_type = create("tipos-usuario", {"NombreTipo": "Alumno"})["TipoUsuarioID"]
            post(client, "administracion/alumnos/importar", {"alumnos": [{"email": email, "datos": {
                "Nombres": "Lector", "ApellidoPaterno": "Ficticio", "ApellidoMaterno": "Ejemplo",
                "DNI": f"TEST-{suffix}", "CodigoUniversitario": suffix, "TipoUsuarioID": reader_type,
            }}]}, 201)
            post(student, "auth/activar", {"email": email, "codigo": suffix, "dni": "no coincide"}, 202)
            assert not list((tmp_path / ".local" / "correo").glob("*.txt"))
            post(student, "auth/activar", {"email": email, "codigo": suffix, "dni": f"TEST-{suffix}"}, 202)
            post(student, "auth/verificar", {"token": mail_token(), "password": password}, 204)
            reader = post(student, "auth/login", {"email": email, "password": password}, 200)["usuario_id"]
            assert student.get("/api/gestion/personal").status_code == 403
            assert student.get("/api/administracion/cuentas").status_code == 403
            profile = student.patch("/api/perfil", json={"Celular": " 999 000 000 "})
            assert profile.status_code == 200, profile.text
            assert profile.json()["Celular"] == "999 000 000"
            photo = BytesIO()
            Image.new("RGB", (8, 8)).save(photo, "PNG")
            image_data = {"content": photo.getvalue(), "headers": {"Content-Type": "image/png"}}
            photo_path = f"/api/imagenes/fotos/lectores/{reader}"
            assert student.put(photo_path, **image_data).status_code == 204
            assert student.get(photo_path).headers["content-type"] == "image/jpeg"
            assert TestClient(app).get(photo_path).status_code == 401

            category = create("categorias", {"NombreCategoria": "Prueba"})["CategoriaID"]
            city = create("ciudades", {"NombreCiudad": "Prueba"})["CiudadID"]
            publisher = create("editoriales", {"NombreEditorial": "Prueba"})["EditorialID"]
            book = create("libros", {
                "Titulo": f"Libro de prueba {suffix}", "Edicion": "1", "AnioImpresion": 2020,
                "NumPaginas": 40, "ClasificacionDewey": "001", "NumEstanteria": 1,
                "CategoriaID": category, "CiudadID": city, "EditorialID": publisher, "EsTraduccion": False,
            })["LibroID"]
            cover = client.put(f"/api/imagenes/portadas/{book}", **image_data)
            assert cover.status_code == 200, cover.text
            assert student.get(cover.json()["portada"]).headers["content-type"] == "image/jpeg"
            item = create("ejemplares", {
                "LibroID": book, "CodigoEjemplar": suffix, "Estado": "Disponible", "TipoAdquisicion": "Compra",
            })["EjemplarID"]
            catalog = student.get(f"/api/catalogo/libros?q={suffix}&disponibles=true").json()
            assert catalog["total"] == 1
            assert catalog["libros"][0]["id"] == book
            reservation = post(student, "circulacion/reservas", {"libro_id": book}, 201)["ReservaID"]
            post(student, "circulacion/reservas", {"libro_id": book}, 409)
            reservations = student.get("/api/circulacion/reservas?estado=pendientes").json()
            assert reservations[0]["ReservaID"] == reservation
            assert reservations[0]["LibroTitulo"] == f"Libro de prueba {suffix}"
            term = create("semestres", {
                "Codigo": suffix, "FechaInicio": (now() - timedelta(days=1)).isoformat(),
                "FechaFin": (now() + timedelta(days=1)).isoformat(), "EstaCancelado": False,
            })["SemestreID"]
            loan_type = create("tipos-prestamo", {"Nombre": "Prueba", "DuracionHoras": 48})["TipoPrestamoID"]
            data = {
                "usuario_id": reader, "ejemplar_id": item, "semestre_id": term,
                "tipo_prestamo_id": loan_type, "reserva_id": reservation,
            }
            post(student, "circulacion/prestamos", data, 403)
            loan = post(client, "circulacion/prestamos", data, 201)["PrestamoID"]
            loans = student.get("/api/circulacion/prestamos?estado=activos").json()
            assert loans[0]["PrestamoID"] == loan
            assert loans[0]["LibroTitulo"] == f"Libro de prueba {suffix}"
            post(client, f"circulacion/prestamos/{loan}/renovar", None, 200)
            post(client, f"circulacion/prestamos/{loan}/devolver", None, 200)
            detail = student.get(f"/api/catalogo/libros/{book}").json()
            assert detail["disponibles"] == 1
            assert detail["ejemplares"] == [{"codigo": suffix, "estado": "Disponible"}]
            direct_loan = post(client, "circulacion/prestamos", {**data, "reserva_id": None}, 201)
            post(client, f"circulacion/prestamos/{direct_loan['PrestamoID']}/devolver", None, 200)
            today = now().date().isoformat()
            report_path = f"/api/administracion/reportes/prestamos.csv?desde={today}&hasta={today}"
            assert student.get(report_path).status_code == 403
            report = client.get(report_path)
            assert report.status_code == 200, report.text
            assert report.headers["content-type"].startswith("text/csv")
            assert f"{loan},{reader},{item}," in report.text

            post(student, "auth/recuperar", {"email": email}, 202)
            token = mail_token()
            new_password = password + "2"
            post(student, "auth/restablecer", {"token": token, "password": new_password}, 204)
            post(student, "auth/restablecer", {"token": token, "password": password}, 400)
            assert student.get("/api/auth/sesion").status_code == 401
            post(student, "auth/login", {"email": email, "password": new_password}, 200)
            post(student, "auth/logout", None, 204)
            assert student.get("/api/auth/sesion").status_code == 401
        finally:
            app.dependency_overrides.clear()
            outer.rollback()
