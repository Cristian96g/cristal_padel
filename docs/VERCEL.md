# Despliegue de prueba en Vercel

Esta configuración publica el build estático de Vite y una única función Node.js que entrega todo `/api`. Express conserva todas sus rutas y Vercel reescribe las rutas del frontend a `index.html`, por lo que `/admin`, `/admin/login` y los enlaces privados admiten recarga directa.

## Importar el repositorio

En **Add New → Project → Import Git Repository**, usar estos valores:

| Opción           | Valor           |
| ---------------- | --------------- |
| Root Directory   | `./`            |
| Framework Preset | `Vite`          |
| Install Command  | `npm ci`        |
| Build Command    | `npm run build` |
| Output Directory | `dist`          |
| Node.js Version  | `22.x`          |

`vercel.json` ya fija instalación, build, salida, rutas y eliminación de la barra final. El build no conecta a MongoDB, no crea administradores y no ejecuta migraciones. La inicialización idempotente de índices y valores ausentes ocurre al arrancar una instancia de la API, igual que en el servidor local.

Activar **Automatically expose System Environment Variables**. Así la API reconoce como orígenes válidos la URL de cada Preview (`VERCEL_URL`/`VERCEL_BRANCH_URL`) además del dominio estable configurado en `APP_ORIGINS`.

## Variables de entorno

Agregar en Vercel, al menos para **Preview** y para el entorno de prueba que se vaya a usar:

| Variable            | Valor esperado                                                    |
| ------------------- | ----------------------------------------------------------------- |
| `MONGODB_URI`       | URI privada `mongodb+srv://...` del usuario de prueba de Atlas    |
| `MONGODB_DATABASE`  | `cristal_padel_vercel_prueba` (base distinta de producción)       |
| `SESSION_SECRET`    | secreto aleatorio de 32 bytes o más                               |
| `TOKEN_SECRET`      | otro secreto independiente, exactamente 32 bytes hexadecimales    |
| `RATE_LIMIT_SECRET` | recomendado: otro secreto independiente de 32 bytes hexadecimales |
| `APP_ORIGINS`       | `https://NOMBRE-DEL-PROYECTO.vercel.app`, sin barra final         |

No crear variables con prefijo `VITE_`: Vite las incorporaría al JavaScript público. Vercel define `NODE_ENV`, `PORT` y sus variables del sistema; no hace falta agregarlas. En Vercel tampoco se configuran `TRUST_PROXY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` ni `MONGODB_DNS_SERVERS`. El código detecta Vercel, confía en su proxy, exige cookies `Secure` y agrega sus URLs HTTPS permitidas. El DNS opcional queda disponible sólo cuando se define explícitamente, para el entorno local que lo necesita.

Usar secretos diferentes de los de producción y conservarlos en el almacén de variables de Vercel. Si `RATE_LIMIT_SECRET` falta, la aplicación usa `TOKEN_SECRET` con separación por propósito; se recomienda definirlo por separado. Los máximos y ventanas `RATE_LIMIT_*` son opcionales y usan los valores provisionales de `.env.example`. `.gitignore` y `.vercelignore` excluyen `.env`, variantes de `.env`, datos temporales de MongoDB y la carpeta local de Vercel. Antes de importar, confirmar que ningún `.env` haya sido agregado previamente al historial de Git.

Preview debe usar una URI y usuario Atlas, nombre de base y secretos distintos de producción. No alcanza con cambiar sólo `MONGODB_DATABASE` si el usuario de la URI conserva permisos sobre otras bases.

## MongoDB Atlas

Crear una base independiente llamada `cristal_padel_vercel_prueba` y un usuario de base de datos exclusivo con permisos `readWrite` sólo sobre ella. El cluster debe ser Atlas o un replica set porque las operaciones de agenda usan transacciones.

Atlas sólo acepta conexiones incluidas en **Security → Network Access → IP Access List**. Para una prueba en un plan de Vercel sin egreso fijo, la alternativa operativa es permitir temporalmente `0.0.0.0/0`; esto permite intentos de conexión desde cualquier red, por lo que exige contraseña larga y única, usuario limitado a la base de prueba y eliminación de la regla al terminar. La opción recomendada para una exposición sostenida es habilitar **Static IPs** de Vercel y autorizar únicamente esas IP, o usar Secure Compute cuando corresponda al plan.

El primer administrador de esta base se crea fuera del build, desde una terminal confiable configurada temporalmente contra la base de prueba, con `npm run admin:create`. No guardar sus variables en Vercel ni convertir ese comando en una tarea de despliegue.

## Persistencia y límites

- Sesiones administrativas: colección `sessions` de MongoDB; sobreviven reinicios e instancias.
- Reservas, pagos, bloqueos, auditoría e idempotencia: MongoDB y transacciones; no dependen de memoria local.
- Conexión: una promesa y un pool MongoDB por instancia caliente, con hasta 10 conexiones. Un arranque fallido puede reintentarse y Vercel no cierra el pool al terminar cada petición.
- Archivos: la aplicación no escribe estado operativo al disco de la función. El frontend y los comprobantes se generan desde datos persistidos.
- Límites de solicitudes: login, creación, consulta y cancelación pública usan contadores transaccionales compartidos en MongoDB con HMAC y TTL. `express-rate-limit` conserva además una defensa local por instancia. Vercel Firewall puede complementar estos controles cuando se configure y verifique en el plan real.

## Verificación posterior al primer Preview

Sin ejecutar tareas de datos durante el build, comprobar en el dominio desplegado:

1. `GET /api/health/live` devuelve 200 y `GET /api/health` confirma Atlas.
2. Recargar `/`, `/admin/login` y `/admin` entrega el frontend; una ruta `/api` inexistente devuelve JSON 404 y no `index.html`.
3. Iniciar y cerrar sesión confirma la cookie `cristal.sid` con `Secure`, `HttpOnly` y `SameSite=Strict`.
4. Crear una reserva de prueba y verla desde otro navegador confirma persistencia compartida e idempotencia.

Esta preparación no publica el proyecto. La comprobación real de TLS, cookies, rewrites y acceso desde la red de Vercel depende del primer Preview.
