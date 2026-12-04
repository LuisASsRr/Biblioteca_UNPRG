# Seguridad de Biblioteca UNPRG

## Alcance

Primera revisión del entorno local. Usa datos ficticios y únicamente la base `Biblioteca_UNPRG_Dev`. No guardes contraseñas, enlaces de activación ni mensajes de prueba en el repositorio.

## Controles revisados

| Control | Comprobación |
| --- | --- |
| Sesión obligatoria | La suite comprueba respuestas 401 sin sesión en personal, gestión de cuentas y configuración. |
| Permisos por rol | La integración comprueba que el alumno no puede consultar cuentas, personal ni reportes, y que el bibliotecario no puede abrir configuración administrativa. |
| Registro | El alta pública valida el padrón y rechaza campos de rol. La creación de cuentas de personal exige el rol administrador y un registro de personal. |
| Sesiones | La API configura la cookie con `HttpOnly` y `SameSite=Strict`. El cierre de sesión elimina su credencial y desactivar una cuenta elimina sus sesiones. |
| Orígenes | La suite comprueba que la API rechaza escrituras de un origen externo y admite el origen local configurado. |
| Imágenes | La suite comprueba la conversión de portadas, los límites de dimensiones de salida y el rechazo de formatos declarados que no coinciden. La integración comprueba que la foto privada requiere sesión. |

## Resultados de la revisión local

- **Verificado:** 7 pruebas aprobadas, incluida la integración con SQL Server de desarrollo. Starlette emitió un aviso de obsolescencia sobre el cliente de pruebas.
- **Verificado:** npm no reportó vulnerabilidades conocidas en las dependencias de producción consultadas.
- **Verificado:** uv no reportó vulnerabilidades conocidas ni estados adversos entre los 39 paquetes Python consultados.

## Comandos

Desde la raíz del repositorio:

```powershell
.\scripts\probar.ps1 -Sql
npm.cmd --prefix frontend audit --omit=dev
uv audit --project backend --locked
```

La integración abre una transacción y revierte los datos ficticios. Los archivos de correo e imágenes de esa prueba se guardan en un directorio temporal. Las auditorías de dependencias requieren acceso a los servicios de avisos.

## Pendientes antes de un despliegue

- Configurar HTTPS, activar el atributo `Secure` de la cookie y comprobarlo desde un navegador contra el entorno desplegado. El valor predeterminado local es `false`.
- Incorporar límites de solicitudes para inicio de sesión, activación y recuperación. La revisión del código no encontró un límite específico para esas rutas.
- Ampliar la matriz de permisos para comprobar que cada lector solo pueda acceder a sus propios datos y verificar cabeceras, correo y registros de auditoría en un entorno de preproducción.
