# Progreso

- Abierto Mi perfil para los tres roles desde el menú y el avatar. El formulario de contraseña se encuentra dentro del perfil.

- Añadido el cambio de contraseña desde una sesión iniciada, con verificación de la clave actual y revocación de sesiones.

- Documentados los pasos desde un clon nuevo, los requisitos de SQL Server y el alta de la primera cuenta local.

- Verificada la suite local de seguridad con SQL Server (7 casos). Las auditorías de npm y uv no reportaron vulnerabilidades conocidas. El manual de instalación, uso y mantenimiento está en `MANUAL.md`.

- Iniciada la revisión de seguridad. Se añadieron comprobaciones de acceso sin sesión a rutas administrativas y se documentaron controles y pendientes en `SEGURIDAD.md`.

Base local en desarrollo con versión de paquete 0.1.0. Inicio del alumno y paneles de administración y personal conectados a la API.

- SQL Server de desarrollo actualizado a la migración 0003. Se añadieron configuración institucional, asociación del padrón con un semestre y observaciones de devolución.
- Implementadas rutas de autenticación, padrón, cuentas, catálogo, gestión, reservas, préstamos, devoluciones, renovaciones, sanciones, perfil, subida de imágenes, exportación CSV de préstamos y resumen básico.
- React compila y FastAPI arrancó. Pasaron las tres pruebas de la API, incluida la integración con SQL Server. Se verificaron autenticación, permisos, catálogo, circulación, perfil, imágenes y reporte CSV con datos ficticios.
- Las exportaciones locales en `referencias/figma/exportaciones/` coinciden con las 58 pantallas del inventario e incluyen 27 recursos de componentes. React usa el panel editorial y los iconos exportados.
- Alumno: inicio, acceso, registro y recuperación por enlace, catálogo, préstamos, reservas, sanciones y perfil.
- Administración y personal: resumen e indicadores, cuentas y roles, gestión académica y bibliográfica, padrón CSV/Excel, reportes CSV y vista imprimible, hemeroteca, carnets y circulación.
- Verificados en el navegador los tres perfiles, las restricciones de acceso, el alta de una facultad, el guardado de configuración y el formulario de préstamo en móvil. Sigue pendiente la comparación visual individual de las 58 referencias, incluidos los pasos de prototipo que el flujo real resuelve por enlace.
- Las horas de reserva y el máximo de renovaciones se pueden ajustar desde Configuración institucional. Los valores iniciales de 24 horas y una renovación proceden de `.env` y requieren confirmación institucional.
