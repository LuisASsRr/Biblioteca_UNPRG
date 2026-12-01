# Progreso

Base local en desarrollo con versión de paquete 0.1.0. Primer bloque visual de acceso y catálogo conectado a la API.

- SQL Server de desarrollo creado. Migraciones 0001 y 0002 aplicadas. El esquema original aporta 22 entidades y 3 tablas intermedias. Se añadieron cuentas, padrón, credenciales y campos de foto. La segunda migración admite ejemplares sin sanción y préstamos sin reserva.
- Implementadas rutas de autenticación, padrón, cuentas, catálogo, gestión, reservas, préstamos, devoluciones, renovaciones, sanciones, perfil, subida de imágenes, exportación CSV de préstamos y resumen básico.
- React compila y FastAPI arrancó. Pasaron las tres pruebas de la API, incluida la integración con SQL Server. Se verificaron autenticación, permisos, catálogo, circulación, perfil, imágenes y reporte CSV con datos ficticios.
- Las exportaciones locales en `referencias/figma/exportaciones/` coinciden con las 58 pantallas del inventario e incluyen 27 recursos de componentes. React usa el panel editorial y los iconos exportados.
- Implementados acceso, registro y recuperación por enlace, catálogo, detalle bibliográfico, préstamos del alumno, reservas, sanciones y perfil. El portal inicial del alumno y las pantallas de administración y personal siguen pendientes.
- Verificados en el navegador local el inicio de sesión, los enlaces a registro y recuperación y la redirección del catálogo sin sesión. La comparación visual completa del portal sigue pendiente.
- Los plazos de reservas y renovaciones son configurables desde `.env`. Los valores iniciales de 24 horas y una renovación requieren confirmación institucional.
