# Progreso

Base local en desarrollo con versión de paquete 0.1.0. La primera versión visual sigue pendiente de Figma.

- SQL Server de desarrollo creado. Migraciones 0001 y 0002 aplicadas. El esquema original aporta 22 entidades y 3 tablas intermedias. Se añadieron cuentas, padrón, credenciales y campos de foto. La segunda migración admite ejemplares sin sanción y préstamos sin reserva.
- Implementadas rutas de autenticación, padrón, cuentas, catálogo, gestión, reservas, préstamos, devoluciones, renovaciones, sanciones, perfil, subida de imágenes, exportación CSV de préstamos y resumen básico.
- React compila y FastAPI arrancó. Pasaron las pruebas de protección de rutas y validación de imágenes. La prueba de integración con SQL Server quedó pendiente de autorización.
- Pendientes las pantallas, los recursos de Figma y las pruebas de navegación, formularios, fidelidad visual y flujos completos.
- Figma MCP agotó la cuota del plan Starter antes de devolver el inventario. La cantidad de pantallas sigue sin confirmar.
- Los plazos de reservas y renovaciones son configurables desde `.env`. Los valores iniciales de 24 horas y una renovación requieren confirmación institucional.
