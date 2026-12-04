# Biblioteca UNPRG | Manual institucional del sistema

| Identificación | Valor |
| --- | --- |
| Código documental | BIB-UNPRG-MAN-01 |
| Edición | 1.0 |
| Versión de referencia del software | 0.1.0 |
| Estado | Borrador para validación institucional |
| Audiencia | Alumnos, personal bibliotecario, administración funcional y soporte técnico |
| Entorno documentado | Desarrollo local en Windows |
| Documentos relacionados | [README](README.md) · [Registro de seguridad](SEGURIDAD.md) |

## 1. Propósito y alcance

El sistema administra el catálogo, la atención a lectores, la circulación de ejemplares y la gestión de cuentas de la Biblioteca UNPRG. Este manual describe el uso de la versión local y los controles que el equipo responsable debe comprobar antes de habilitar el servicio institucional.

| Sección | Contenido |
| --- | --- |
| 2 | Instalación y comprobación inicial |
| 3 | Permisos, altas y procedimientos de biblioteca |
| 4 | Arquitectura, datos e interfaces |
| 5 | Operación técnica y atención de incidencias |
| 6 | Aceptación y control de cambios |

## 2. Instalación y comprobación inicial

Instala Git, Node.js con npm, uv, SQL Server local y el controlador ODBC indicado en `.env.example`. Desde la raíz ejecuta `.\scripts\configurar.ps1` para instalar las dependencias, crear la base de desarrollo y aplicar las migraciones. El script conserva el archivo `.env` si ya existe. Usa `.\scripts\iniciar.ps1` para abrir el sistema.

- Portal en [127.0.0.1:5173](http://127.0.0.1:5173/).
- Referencia interactiva de la API en [Swagger](http://127.0.0.1:8001/docs).
- La base admitida por esta configuración es `Biblioteca_UNPRG_Dev`. El acceso SQL utiliza la identidad de Windows del proceso.

Ejecuta los comandos desde la raíz del repositorio en PowerShell:

```powershell
.\scripts\configurar.ps1
.\scripts\iniciar.ps1
```

Con el servicio iniciado, comprueba que `GET /api/health` y `GET /api/ready` respondan con HTTP 200 en el puerto 8001. El primero confirma que la API responde y el segundo comprueba el acceso al esquema en SQL Server. Abre el portal y comprueba que muestra la pantalla de acceso. Para detener una ejecución iniciada en la terminal, pulsa **Ctrl+C**. Usa `.\scripts\iniciar.ps1 -SoloApi` cuando necesites ejecutar únicamente el servidor de la API.

## 3. Permisos y procedimientos de biblioteca

| Rol | Operaciones |
| --- | --- |
| Alumno | Activa su cuenta desde el padrón. Consulta el catálogo y la disponibilidad, solicita reservas y revisa sus préstamos, sanciones y perfil. |
| Personal bibliotecario | Consulta el resumen, administra el catálogo operativo y registra atención en hemeroteca, préstamos, reservas, devoluciones, renovaciones y sanciones. |
| Administrador | Gestiona personal, cuentas, permisos, facultades, escuelas, semestres, padrón, configuración y reportes. También accede a circulación. |

El personal bibliotecario puede consultar lectores, semestres, tipos de préstamo y tipos de sanción para operar. Su mantenimiento corresponde al administrador. La API comprueba el rol en cada ruta protegida y limita las consultas del alumno a su propia cuenta en los flujos de circulación.

### Alta de cuentas y activación

1. Crea la primera cuenta con `python -m app.core.crear_admin` desde el entorno Python de `backend`.
2. Para un administrativo o bibliotecario, registra a la persona en **Personal**. En **Usuarios y permisos**, crea su cuenta y vincúlala al registro. El código universitario se usa para alumnos.
3. Para alumnos, prepara el CSV o Excel con los encabezados que indica **Importar padrón** y selecciona el semestre correspondiente. Guarda DNI y código como texto para preservar ceros iniciales. El alumno activa su cuenta con los datos del padrón.
4. En desarrollo, los enlaces de activación y recuperación aparecen en `.local/correo/`. Trátalos como credenciales temporales.

**Comprobación del alta de personal.** Verifica que la cuenta aparezca activa en **Usuarios y permisos** con el rol correcto y que el titular ingrese al portal que le corresponde. Para retirar el acceso, desactiva la cuenta desde ese módulo. El sistema revoca sus sesiones y bloquea la desactivación de la cuenta con la que se está operando.

**Comprobación del padrón.** Descarga la plantilla desde **Importar padrón**. Los campos obligatorios son `email`, `Nombres`, `ApellidoPaterno`, `ApellidoMaterno`, `DNI` y `CodigoUniversitario`. `Celular` y `Direccion` son opcionales. Selecciona el tipo de lector y el semestre. Revisa la vista previa, importa y verifica que la cantidad registrada coincida con la esperada. Si aparecen duplicados, revisa el archivo y los registros existentes antes de repetir la carga. Si el alumno no recibe el enlace local, comprueba la coincidencia entre su correo, código y DNI y revisa el buzón local.

### Cambio de contraseña sin correo

Con una sesión abierta, abre **Mi perfil** desde el menú lateral o el avatar. En la sección **Cambiar contraseña**, ingresa tu contraseña actual y confirma una nueva de al menos 12 caracteres. Al guardar, el portal revoca las sesiones y los enlaces pendientes de esa cuenta. Vuelve a entrar con la nueva contraseña. Este flujo está disponible para todos los roles.

### Catálogo, circulación y reportes

- Configura categorías, editoriales y ciudades. Registra el título, vincula autores y añade ejemplares con códigos propios. La disponibilidad se calcula a partir de los ejemplares.
- Registra reservas y préstamos desde **Operaciones**. Para devolver un ejemplar, registra su estado y las observaciones. Consulta las reglas de renovación en **Configuración institucional**.
- Registra sanciones y su estado de pago desde circulación. Las acciones de pago registran el estado en el sistema.
- En **Hemeroteca**, registra publicaciones, autores y consultas. En **Carnets**, registra carnets y sus emisiones.
- En **Reportes**, selecciona el intervalo para consultar préstamos, descargar CSV o imprimir. Los rangos usan la zona horaria de Lima.

### Procedimientos de circulación

| Operación | Datos o condiciones previas | Resultado que debe comprobarse |
| --- | --- | --- |
| Reservar | Seleccionar el título. Si registra el personal, identificar también al lector. Debe existir disponibilidad y el lector no debe tener otra reserva activa del mismo título. | La reserva figura pendiente con una fecha de vencimiento según la configuración. |
| Prestar | Identificar al lector y el ejemplar disponible. Seleccionar un semestre vigente y un tipo de préstamo con duración. Si se atiende una reserva, comprobar que corresponda al lector y al título. La cuenta operadora debe estar vinculada a personal. | El préstamo queda activo, el ejemplar queda prestado y la reserva vinculada pasa a atendida. |
| Devolver | Localizar el préstamo, revisar físicamente el ejemplar e indicar su estado y las observaciones que correspondan. | El préstamo figura devuelto con fecha real. El ejemplar queda en el estado registrado. |
| Renovar | El préstamo debe estar activo, sin vencer y dentro del máximo de renovaciones. | Se actualiza la fecha prevista y se conserva el historial de renovación. |
| Registrar una sanción | Verificar el lector y el tipo de sanción. Si se vincula a un préstamo, comprobar que pertenece al lector. | La sanción aparece en su listado. El registro de pago y la resolución se gestionan desde sus acciones respectivas. |

### Controles para el cierre de atención

Revisa las devoluciones registradas, el estado de los ejemplares observados y las reservas pendientes. Si se genera un CSV, verifica el intervalo y entrega el archivo únicamente al destinatario autorizado. Al terminar el turno, cierra la sesión en los equipos compartidos.

## 4. Arquitectura, datos e interfaces

| Ubicación | Responsabilidad |
| --- | --- |
| `frontend/src/main.tsx` | Rutas públicas y rutas protegidas por rol. |
| `frontend/src/features/` | Pantallas de acceso, catálogo, perfil y operaciones. |
| `frontend/src/services/` | Solicitudes HTTP y gestión de la sesión en React. |
| `backend/app/api/` | Autenticación, administración, catálogo, circulación, gestión, perfil e imágenes. La API comprueba los permisos aunque se llame fuera de React. |
| `backend/app/models/` | Modelos SQLAlchemy para cuentas, credenciales y registros de la biblioteca. |
| `backend/migrations/` | Versiones del esquema de datos. |
| `referencias/figma/` | Inventario y exportaciones del diseño. |

El navegador envía la cookie de sesión a la API. La API valida la cuenta, aplica los permisos y consulta SQL Server. Los préstamos enlazan lectores, ejemplares y personal. Las reservas enlazan lectores y títulos. Las credenciales se almacenan separadas de lectores y personal.

### Familias de la API

| Prefijo | Función |
| --- | --- |
| `/api/auth` | Activación, inicio y cierre de sesión, consulta de sesión y recuperación. |
| `/api/catalogo` | Búsqueda, filtros, detalle de libros y relaciones bibliográficas. |
| `/api/circulacion` | Indicadores del lector, reservas, préstamos, devoluciones, renovaciones y sanciones. |
| `/api/gestion` | Mantenimiento de registros, carnets y hemeroteca. |
| `/api/administracion` | Padrón, cuentas, configuración, indicadores y exportación de préstamos. |
| `/api/perfil` y `/api/imagenes` | Datos de perfil, fotografías y portadas. |

El contrato de cada operación, incluidos campos y respuestas, se consulta en Swagger. Como guía para soporte, HTTP 401 indica ausencia de sesión válida, 403 indica que la operación está prohibida, 409 señala un conflicto con el estado del registro y 422 indica datos que no superaron la validación.

### Configuración y almacenamiento

| Elemento | Uso |
| --- | --- |
| `.env.example` y `.env` | Plantilla y configuración efectiva. El origen autorizado del frontend, SQL Server, las cookies y el correo local se configuran aquí. |
| SQL Server | Lectores, personal, cuentas, credenciales, catálogo y transacciones de biblioteca. |
| `.local/portadas/` | Archivos de portada. Se respaldan junto con la base para conservar las referencias del catálogo. |
| `.local/correo/` | Enlaces temporales generados en desarrollo. Su acceso debe limitarse al equipo autorizado y su contenido debe quedar fuera de Git. |

## 5. Operación técnica y atención de incidencias

| Síntoma | Diagnóstico inicial | Comprobación de recuperación |
| --- | --- | --- |
| El portal o la API no inicia | Confirma qué proceso utiliza los puertos 5173 y 8001. Revisa la salida del script y comprueba que la instalación terminó. | Abre el portal y consulta `/api/health`. |
| `/api/ready` responde 503 | Revisa el servicio SQL Server, el controlador ODBC, la base configurada, los permisos de Windows y las migraciones. | Confirma HTTP 200 y consulta el catálogo. |
| Una cuenta no puede entrar | Comprueba su estado, el correo y la activación. Si el error es de permisos en un módulo, revisa el rol asignado. | Verifica que el titular entra y ve su portal sin divulgar su contraseña. |
| No se puede registrar un préstamo | Comprueba la disponibilidad, el semestre, el tipo de préstamo, la reserva y la vinculación de la cuenta con personal. | Consulta el préstamo y el estado del ejemplar después de guardar. |

En una incidencia registra fecha y hora, rol, módulo, pasos, mensaje, resultado esperado y alcance. Adjunta evidencia con los datos personales y las credenciales ocultos. Deriva los problemas de registros y reglas a la administración funcional y los fallos de ejecución, base o servicio a soporte técnico.

### Respaldo, restauración y actualización

1. Antes de una migración, registra la versión actual, crea un respaldo de SQL Server y conserva la copia correspondiente de las portadas y de la configuración autorizada.
2. Prueba la actualización en desarrollo. Desde `backend`, ejecuta `uv run --locked python -m alembic upgrade head` con el entorno configurado.
3. Ejecuta `.\scripts\probar.ps1 -Sql` desde la raíz. Comprueba disponibilidad, catálogo y acceso con cuentas ficticias.
4. Si la actualización falla, conserva la evidencia y evalúa la recuperación con el responsable de la base. Verifica que la copia pueda restaurarse en un entorno autorizado antes de dar por recuperado el servicio.

## 6. Aceptación y control de cambios

| Comprobación para el cierre | Evidencia esperada |
| --- | --- |
| Instalación y actualización | Resultado del arranque, migraciones aplicadas y comprobaciones HTTP. |
| Acceso por rol | Cuenta ficticia por rol y resultado de comprobación de las rutas permitidas y restringidas. |
| Operación bibliotecaria | Una transacción de prueba que cubra reserva, préstamo, devolución y reporte. |
| Seguridad y recuperación | Resultados de seguridad, restauración probada y responsables que validan los pendientes. |

Las evidencias de revisión local y los pendientes de producción se mantienen en el [registro de seguridad](SEGURIDAD.md). Para aprobar una puesta en servicio, registra el entorno evaluado, la versión, el responsable de validación y la evidencia de cada criterio.

| Edición | Cambio documental | Estado |
| --- | --- | --- |
| 1.0 | Estructura institucional, procedimientos por rol, soporte técnico y criterios de aceptación. | Pendiente de validación institucional. |
