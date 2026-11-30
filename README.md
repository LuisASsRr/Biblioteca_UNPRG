# Biblioteca UNPRG

Proyecto local con React, Vite, FastAPI y SQL Server. Requisitos de Windows: Git, Node.js con npm, uv, SQL Server local y ODBC Driver 17 o 18.

```powershell
.\scripts\configurar.ps1
.\scripts\iniciar.ps1
.\scripts\probar.ps1
```

- Frontend en [localhost:5173](http://localhost:5173). Las pantallas del diseño oficial están pendientes de acceso a Figma.
- Swagger en [localhost:8001/docs](http://localhost:8001/docs). Usa `-SoloApi` para iniciar solo FastAPI.
- `probar.ps1 -Sql` incluye la prueba de integración con datos ficticios dentro de una transacción revertida al terminar.
- El correo de prueba se escribe en `.local/correo/`. Swagger permite completar la activación y recuperación mediante los tokens.

Para crear la primera cuenta administrativa, ejecuta lo siguiente desde `backend/`.

```powershell
.\.venv\Scripts\python.exe -m app.core.crear_admin
```
