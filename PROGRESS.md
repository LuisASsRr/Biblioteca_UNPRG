# Progreso

Base local en desarrollo con versión de paquete 0.1.0. La primera versión visual sigue pendiente de Figma.

- SQL Server de desarrollo creado. Migraciones 0001 y 0002 aplicadas. El esquema original aporta 22 entidades y 3 tablas intermedias. Se añadieron cuentas, padrón, credenciales y campos de foto. La segunda migración admite ejemplares sin sanción y préstamos sin reserva.
- Implementadas rutas de autenticación, padrón, cuentas, catálogo, gestión, reservas, préstamos, devoluciones, renovaciones, sanciones, perfil, subida de imágenes, exportación CSV de préstamos y resumen básico.
- React compila y FastAPI arrancó. Pasaron las tres pruebas de la API, incluida la integración con SQL Server. Se verificaron autenticación, permisos, catálogo, circulación, perfil, imágenes y reporte CSV con datos ficticios.
- Pendientes las pantallas, los recursos de Figma y las pruebas de navegación, formularios, fidelidad visual y flujos completos.
- El 1 de diciembre el conector oficial de Figma volvió a indicar que la cuota del plan Starter estaba agotada. La apertura directa tampoco devolvió el archivo. La cantidad de pantallas sigue sin confirmar.
- Los plazos de reservas y renovaciones son configurables desde `.env`. Los valores iniciales de 24 horas y una renovación requieren confirmación institucional.
