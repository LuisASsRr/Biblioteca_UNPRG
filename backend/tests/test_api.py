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
from app.core.preferences import library_day
from app.main import app
from app.models.auth import Cuenta
from app.models.biblioteca import Personal


def test_api_health_and_protection():
    client = TestClient(app)
    assert client.get("/api/health").json() == {"estado": "ok"}
    assert client.get("/api/auth/sesion").status_code == 401
    assert client.get("/api/gestion/personal").status_code == 401
    assert client.post("/api/auth/logout", headers={"origin": "https://example.org"}).status_code == 403
    assert client.post("/api/auth/logout", headers={"origin": "http://127.0.0.1:5173"}).status_code == 204
    assert client.post("/api/auth/activar", json={
        "email": "lector@example.com", "codigo": "12345", "rol": "administrador",
    }).status_code == 422


@pytest.mark.parametrize(("method", "path", "payload"), [
    ("GET", "/api/administracion/cuentas", None),
    ("POST", "/api/administracion/cuentas", {
        "email": "personal@example.com", "password": "Clave ficticia 123!",
        "rol": "administrador", "personal_id": 1,
    }),
    ("PATCH", "/api/administracion/cuentas/1", {"activa": False}),
    ("GET", "/api/administracion/configuracion", None),
])
def test_administracion_requiere_sesion(method, path, payload):
    response = TestClient(app).request(method, path, json=payload)
    assert response.status_code == 401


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
    librarian = TestClient(app)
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
            changes = client.put("/api/administracion/configuracion", json={
                "nombre": f"Biblioteca de prueba {suffix}", "correo_soporte": None, "horario": None,
                "horas_reserva": 18, "max_renovaciones": 1,
            })
            assert changes.status_code == 200, changes.text
            assert changes.json()["horas_reserva"] == 18
            term = create("semestres", {
                "Codigo": suffix, "FechaInicio": (now() - timedelta(days=1)).isoformat(),
                "FechaFin": (now() + timedelta(days=1)).isoformat(), "EstaCancelado": False,
            })["SemestreID"]
            operator = create("personal", {
                "Nombres": "Operador", "ApellidoPaterno": "Ficticio", "ApellidoMaterno": "Prueba",
                "AreaTrabajo": "Biblioteca", "Turno": "Mañana", "EstadoPer": "Activo",
            })["PersonalID"]
            staff_email = f"personal-{suffix}@example.com"
            post(client, "administracion/cuentas", {
                "email": staff_email, "password": password, "rol": "bibliotecario", "personal_id": operator,
            }, 201)
            post(librarian, "auth/login", {"email": staff_email, "password": password}, 200)
            assert librarian.get("/api/administracion/configuracion").status_code == 403
            assert librarian.get("/api/gestion/semestres").status_code == 200
            assert client.get(f"/api/administracion/cuentas?rol=bibliotecario&q={suffix}").json()[0]["email"] == staff_email
            reader_type = create("tipos-usuario", {"NombreTipo": "Alumno"})["TipoUsuarioID"]
            post(client, "administracion/alumnos/importar", {"semestre_id": term, "alumnos": [{"email": email, "datos": {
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
            assert student.get("/api/administracion/biblioteca").json()["nombre"] == f"Biblioteca de prueba {suffix}"
            assert student.get("/api/circulacion/mis-indicadores").json()["prestamos"] == 0
            card = post(librarian, "gestion/carnets/emitir", {"carnet": {
                "CodigoCarnet": suffix, "Estado": "Activo", "UsuarioID": reader,
            }, "emision": {
                "FechaEmision": now().isoformat(), "TipoEmision": "Primera emisión", "Estado": True,
                "Motivo": "Prueba", "NumeroVoucher": suffix,
            }}, 201)
            assert card["emision"]["CarnetID"] == card["carnet"]["CarnetID"]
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
            author = create("autores", {
                "Nombres": f"Autor {suffix}", "ApellidoPaterno": "Ficticio", "ApellidoMaterno": "Prueba",
            })["AutorId"]
            links = {"autores": [author], "categorias": [category]}
            assert client.put(f"/api/catalogo/libros/{book}/relaciones", json=links).status_code == 204
            assert client.get(f"/api/catalogo/libros/{book}/relaciones").json() == links
            document = create("hemeroteca", {"Titulo": suffix, "TipoDocumento": "Revista", "Estado": "Activo"})["DocumentoID"]
            assert librarian.put(f"/api/gestion/hemeroteca/{document}/autores", json={"autores": [author]}).status_code == 204
            assert librarian.get(f"/api/gestion/hemeroteca/{document}/autores").json() == {"autores": [author]}
            assert librarian.get(f"/api/gestion/libros?q={suffix}").json()["total"] == 1
            cover = client.put(f"/api/imagenes/portadas/{book}", **image_data)
            assert cover.status_code == 200, cover.text
            assert student.get(cover.json()["portada"]).headers["content-type"] == "image/jpeg"
            item = create("ejemplares", {
                "LibroID": book, "CodigoEjemplar": suffix, "Estado": "Disponible", "TipoAdquisicion": "Compra",
            })["EjemplarID"]
            catalog = student.get(f"/api/catalogo/libros?q={suffix}&disponibles=true").json()
            assert catalog["total"] == 1
            assert catalog["libros"][0]["id"] == book
            reservation = post(librarian, "circulacion/reservas/registro", {"libro_id": book, "usuario_id": reader}, 201)["ReservaID"]
            post(student, "circulacion/reservas", {"libro_id": book}, 409)
            reservations = student.get("/api/circulacion/reservas?estado=pendientes").json()
            assert reservations[0]["ReservaID"] == reservation
            assert reservations[0]["LibroTitulo"] == f"Libro de prueba {suffix}"
            assert student.get("/api/circulacion/mis-indicadores").json()["reservas"] == 1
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
            assert librarian.get(f"/api/circulacion/renovaciones?q={suffix}").json()[0]["PrestamoID"] == loan
            note = "Ejemplar revisado"
            returned = post(client, f"circulacion/prestamos/{loan}/devolver", {"estado_ejemplar": "Disponible", "observaciones": note}, 200)
            assert returned["ObservacionesDevolucion"] == note
            detail = student.get(f"/api/catalogo/libros/{book}").json()
            assert detail["disponibles"] == 1
            assert detail["ejemplares"] == [{"codigo": suffix, "estado": "Disponible"}]
            assert detail["autores"] == [f"Autor {suffix} Ficticio Prueba"]
            direct_loan = post(client, "circulacion/prestamos", {**data, "reserva_id": None}, 201)
            post(client, f"circulacion/prestamos/{direct_loan['PrestamoID']}/devolver", None, 200)
            today = library_day(now()).isoformat()
            report_path = f"/api/administracion/reportes/prestamos.csv?desde={today}&hasta={today}"
            assert student.get(report_path).status_code == 403
            report = client.get(report_path)
            assert report.status_code == 200, report.text
            assert report.headers["content-type"].startswith("text/csv")
            assert f"{loan},{reader},{item}," in report.text
            assert any(row["PrestamoID"] == loan for row in client.get(report_path.replace(".csv", "")).json()["registros"])
            summary = librarian.get("/api/administracion/resumen")
            assert summary.status_code == 200, summary.text
            assert len(summary.json()["circulacion_semanal"]) == 7
            assert summary.json()["prestamos_hoy"] >= 2
            sanction_type = create("tipos-sancion", {"Nombre": suffix, "Descripcion": "Prueba", "MontoSancion": 1})["TipoSancionID"]
            sanction = post(librarian, "circulacion/sanciones", {
                "usuario_id": reader, "tipo_sancion_id": sanction_type, "descripcion": suffix,
            }, 201)["SancionID"]
            assert post(librarian, f"circulacion/sanciones/{sanction}/registrar-pago", None, 200)["EstadoPago"] == "Pagado"
            post(librarian, f"circulacion/sanciones/{sanction}/resolver", None, 200)
            assert librarian.get(f"/api/circulacion/sanciones?estado=resueltas&q={suffix}").json()[0]["SancionID"] == sanction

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
