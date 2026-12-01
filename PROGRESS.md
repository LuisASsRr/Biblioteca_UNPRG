# Progreso

Base local en desarrollo con versión de paquete 0.1.0. El conector de Figma ya devuelve el diseño oficial.

- SQL Server de desarrollo creado. Migraciones 0001 y 0002 aplicadas. El esquema original aporta 22 entidades y 3 tablas intermedias. Se añadieron cuentas, padrón, credenciales y campos de foto. La segunda migración admite ejemplares sin sanción y préstamos sin reserva.
- Implementadas rutas de autenticación, padrón, cuentas, catálogo, gestión, reservas, préstamos, devoluciones, renovaciones, sanciones, perfil, subida de imágenes, exportación CSV de préstamos y resumen básico.
- React compila y FastAPI arrancó. Pasaron las tres pruebas de la API, incluida la integración con SQL Server. Se verificaron autenticación, permisos, catálogo, circulación, perfil, imágenes y reporte CSV con datos ficticios.
- Inventario verificado de 58 pantallas en `referencias/figma/pantallas.json`. Ocho pantallas de acceso, registro y recuperación tienen contexto en `referencias/figma/contexto-acceso.txt` y capturas verificadas en `referencias/figma/capturas/`.
- Pendientes la descarga de la ilustración oficial (el servidor no respondió a tiempo), los contextos restantes, la implementación de las pantallas y la verificación visual.
- Los plazos de reservas y renovaciones son configurables desde `.env`. Los valores iniciales de 24 horas y una renovación requieren confirmación institucional.
