# Biblioteca UNPRG

Proyecto local con React, Vite, FastAPI y SQL Server. Requisitos de Windows: Git, Node.js con npm, uv, SQL Server local y ODBC Driver 17 o 18.

```powershell
.\scripts\configurar.ps1
.\scripts\iniciar.ps1
.\scripts\probar.ps1
```

- Frontend en [127.0.0.1:5173](http://127.0.0.1:5173). Incluye acceso, catálogo y operaciones del alumno. Las pantallas pendientes figuran en `PROGRESS.md`.
- Swagger en [localhost:8001/docs](http://localhost:8001/docs). Usa `-SoloApi` para iniciar solo FastAPI.
- `probar.ps1 -Sql` incluye la prueba de integración con datos ficticios dentro de una transacción revertida al terminar.
- El correo de prueba se escribe en `.local/correo/`. Abre el enlace del mensaje local para completar la activación o recuperación desde React.

Para crear la primera cuenta administrativa, ejecuta lo siguiente desde `backend/`.

```powershell
.\.venv\Scripts\python.exe -m app.core.crear_admin
```
