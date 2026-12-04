# Biblioteca UNPRG

Consulta el [manual de instalación, uso y mantenimiento](MANUAL.md).

Consulta [Seguridad de Biblioteca UNPRG](SEGURIDAD.md) para reproducir las comprobaciones y revisar los pendientes de despliegue.

Proyecto local con React, Vite, FastAPI y SQL Server.

## Arranque desde un clon nuevo

En Windows, instala Git, Node.js con npm, uv, SQL Server local accesible en `localhost` y ODBC Driver 17 o 18. La cuenta de Windows que ejecuta la configuración debe poder crear `Biblioteca_UNPRG_Dev` y aplicar sus migraciones. Si solo tienes el controlador ODBC 18, copia `.env.example` a `.env` y ajusta `BIBLIOTECA_SQL_DRIVER` antes de configurar.

```powershell
git clone https://github.com/LuisASsRr/Biblioteca_UNPRG.git
cd Biblioteca_UNPRG
.\scripts\configurar.ps1

# Solo la primera vez en una base nueva. El comando solicita correo y contraseña.
Push-Location backend
.\.venv\Scripts\python.exe -m app.core.crear_admin
Pop-Location

.\scripts\iniciar.ps1
```

La configuración instala las versiones fijadas de las dependencias y crea el esquema de la base local. Cada clon usa una base propia en el equipo donde se ejecuta y requiere su propia cuenta inicial si parte de una base nueva. Si dos clones usan la misma instancia de SQL Server en el mismo equipo, ambos usarán `Biblioteca_UNPRG_Dev`. Para comprobar la instalación, detén el servidor y ejecuta `.\scripts\probar.ps1 -Sql`.

- Frontend en [127.0.0.1:5173](http://127.0.0.1:5173). La cuenta determina el portal de alumno, administración o personal.
- Swagger en [localhost:8001/docs](http://localhost:8001/docs). Usa `-SoloApi` para iniciar solo FastAPI.
- `probar.ps1 -Sql` incluye la prueba de integración con datos ficticios dentro de una transacción revertida al terminar.
- El correo de prueba se escribe en `.local/correo/`. Abre el enlace del mensaje local para completar la activación o recuperación desde React.
