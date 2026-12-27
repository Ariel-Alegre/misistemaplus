# MiSistemaPlus

Tu negocio, tu sistema. Desarrollado por Elaritech.

## Estado de desarrollo

El servidor Express usa Sequelize y PostgreSQL. Admin Root usa Next.js y Ant Design. Los clientes web y Electron comparten la interfaz y la lógica comercial. Cloud guarda un documento JSONB por negocio con bloqueo transaccional e identificadores de operación. Desktop conserva los datos en PGlite dentro de userData y obtiene la licencia firmada desde el servidor.

## Desarrollo local

Usar Node 22.14 y npm 11. Ejecutar desde la raíz:

1. `npm ci`. En una copia nueva, copiar los cuatro archivos .env.example a .env dentro de sus respectivas carpetas.
2. `npm run setup` genera secretos, credenciales iniciales y claves Ed25519 de desarrollo. Consultar ROOT_EMAIL y ROOT_PASSWORD en server/.env. El primer acceso exige cambiar la contraseña.
3. En Windows con PostgreSQL 17, `npm run db:local` crea una instancia de desarrollo en el puerto 55433 y configura DATABASE_URL si conserva el valor inicial. Para detenerla usar `npm run db:stop`. También se puede usar Docker Compose en el puerto 5432 o una instancia existente con su propia URL.
4. `npm run db:migrate` crea las tablas y planes. `npm run db:seed` crea el administrador y las cuentas cloud@misistemaplus.test y desktop@misistemaplus.test en desarrollo. Las tres usan inicialmente ROOT_PASSWORD. El administrador raíz debe cambiarla al ingresar por primera vez. Los propietarios ingresan directamente. El seeder no restablece contraseñas existentes.
5. Ejecutar `npm run dev:server` y `npm run dev:admin` en terminales distintas. Abrir http://localhost:3000 y comprobar http://localhost:3001/health.
6. Ejecutar `npm run lint`, `npm run typecheck`, `npm test`, `npm run build -w server` y `npm run build -w admin-root`.

Los precios iniciales y días de prueba se almacenan en plans. JWT_ACCESS_EXPIRES_IN controla los tokens de acceso (15 minutos por defecto). JWT_REFRESH_EXPIRES_IN se aplica a sesiones temporales. Web y Admin Root usan cookies HttpOnly, Secure y Partitioned renovadas al recuperar la sesión. Desktop conserva la sesión cifrada con safeStorage. Las sesiones persistentes se revocan al cerrar sesión, cambiar la contraseña o retirar el acceso. Antes de actualizar los clientes ejecutar la migración para admitir sesiones sin vencimiento. En la web se requiere HTTPS o localhost y un navegador que acepte las cookies.

## Clientes y verificaciones

Ejecutar `npm run dev:client` para la web y `npm run dev:desktop` para Electron. El primer acceso Desktop requiere conexión. La licencia y el hash del usuario se guardan cifrados mediante safeStorage. Las copias manuales se vinculan al perfil de Windows y al negocio. Antes de restaurar se crea una copia previa.

`npm run build` compila los cuatro proyectos. `npm run build:desktop` genera el instalador NSIS en client-desktop/release. La compilación incorpora la clave pública de server/public.pem y la URL del servidor de desarrollo. Para producción definir MSP_PUBLIC_PATH y VITE_REMOTE_API_URL antes de compilar. Configurar el certificado de firma de código en Electron Builder y el icono mediante build.win.icon.

`node tests/postgres.mjs` usa una instancia PostgreSQL 17 temporal en el puerto 55432. Agregar --browser para probar con Edge. `node tests/desktop.mjs` comprueba el arranque del ejecutable empaquetado con perfil temporal.

## Producción

Configurar Railway desde la raíz con railway.toml, PostgreSQL, secretos independientes y claves Ed25519 en archivos secretos. Ejecutar `npm run bootstrap -w server` una vez tras migrar. Usar https://misistemaplus-production.up.railway.app para API y Socket.IO, con CORS restringido a app.misistemaplus.com y root.misistemaplus.com. Publicar client/dist con redirección de rutas a index.html. Admin Root requiere un proceso Next.js. Configurar las variables públicas antes de compilar.

Programar respaldos de PostgreSQL con pg_dump en formato personalizado y almacenamiento externo cifrado. Probar pg_restore en una base aislada antes de recuperar producción. Para imágenes se necesita almacenamiento persistente externo y una política de respaldo independiente.

## Pendientes

El propietario Cloud puede crear empleados con permisos predefinidos y revocar accesos. Admin Root registra pagos manuales con importes en centavos, descuentos, promociones y vencimientos. Desktop consulta la licencia al reconectar y cada minuto. Los fallos de red permiten seguir trabajando con una licencia local válida.

En Ventas se pueden combinar productos y medios de pago. Los comprobantes internos admiten PDF y formatos de impresión A4, 58 y 80 mm. Garantías registra vencimientos, condiciones y reclamos. Reportes permite filtrar ventas y caja por fechas y moneda, con capital de inventario al momento de la consulta.

En Inicio de Desktop, Configuración e historial permite ajustar la frecuencia de las copias automáticas o desactivarlas. Se guardan en la carpeta backups del perfil de la aplicación y se ejecutan con sesión iniciada. La restauración se realiza seleccionando el archivo .msp desde Restaurar.

Faltan permisos configurables por acción, empleados Desktop, recuperación por correo, informes avanzados, generación de contenido, imágenes y pruebas completas de restauración. La plataforma sigue en desarrollo.

