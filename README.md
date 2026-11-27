# Cristal Pádel · React + Express + MongoDB

Reservas compartidas con confirmación automática y pago presencial. La web pública conserva el CSS, el runtime y las animaciones originales. `/admin/login` y `/admin` permiten administrar las dos canchas.

## Requisitos y configuración

Node.js 22.18+ (rama 22) o 24.11+, npm y MongoDB 7+ con **replica set** o MongoDB Atlas. Un servidor standalone no admite las transacciones utilizadas y la aplicación rechaza esa configuración.

```powershell
npm ci
Copy-Item .env.example .env
```

Completá `MONGODB_URI`, `MONGODB_DATABASE`, `SESSION_SECRET`, `TOKEN_SECRET` y `APP_ORIGINS`. También se recomienda definir `RATE_LIMIT_SECRET`. Generá valores independientes con este comando, ejecutándolo una vez para cada secreto:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`TOKEN_SECRET` debe conservarse junto con los respaldos: cifra los enlaces privados para recuperar exactamente la misma respuesta en un reintento. Cambiar `SESSION_SECRET` invalida las sesiones existentes. `RATE_LIMIT_SECRET` es opcional y, si falta, usa `TOKEN_SECRET` con separación por propósito; en entornos publicados conviene establecer otro valor de 64 caracteres hexadecimales. Los límites provisionales y sus variables opcionales figuran en `.env.example` y `docs/SECURITY-REVIEW.md`. No uses prefijo `VITE_` para secretos.

Para MongoDB Atlas, creá una base y un usuario con permisos sobre ella, habilitá la IP del servidor y pegá su URI `mongodb+srv://...` en `.env`. No se incluyen credenciales predeterminadas.

Si Node falla al resolver los registros SRV de Atlas con el DNS predeterminado, podés configurar opcionalmente `MONGODB_DNS_SERVERS=8.8.8.8,8.8.4.4` en `.env`. Acepta IPs DNS separadas por comas; vacío conserva el comportamiento predeterminado. Reiniciá el backend después de cambiarlo. `server/dns.js` configura tanto `node:dns` como `node:dns/promises` antes de crear cualquier cliente MongoDB mediante `server/database.js`; se aplica al servidor, `admin:create` y la comprobación de conexión. No cambia el DNS del sistema operativo, pero sí el resolver de Node para ese proceso.

Para comprobar la conexión real sin inicializar colecciones, crear administradores ni modificar reservas:

```sh
npm run db:check
```

El comando conecta y ejecuta `ping`; informa el resultado sin imprimir la URI, las credenciales ni los secretos.

Alternativa de desarrollo local con Docker (puerto accesible sólo desde esta computadora, volumen persistente):

```sh
docker run -d --name cristal-mongo -p 127.0.0.1:27017:27017 -v cristal-mongo-data:/data/db mongo:7.0 --replSet rs0 --bind_ip_all
docker exec cristal-mongo mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

Usá `mongodb://127.0.0.1:27017/?replicaSet=rs0` como URI. Este ejemplo sin autenticación es exclusivamente para desarrollo local; en producción usá Atlas o un replica set autenticado y protegido.

## Crear el primer administrador

Completá temporalmente `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `.env` (contraseña de 12 a 200 caracteres) y ejecutá:

```sh
npm run admin:create
```

El comando guarda un hash scrypt con salt aleatorio. Luego quitá `ADMIN_PASSWORD` y `ADMIN_EMAIL` del archivo/entorno. Podés repetir el comando con otro email para otro administrador; no reemplaza cuentas existentes.

## Ejecutar frontend y backend

En dos terminales:

```sh
npm run server
npm run dev -- --port 5173 --strictPort
```

Abrí `http://localhost:5173/` y `http://localhost:5173/admin`. Vite redirige `/api` a `127.0.0.1:3001`. Si cambiás el puerto del backend, actualizá también el proxy de `vite.config.js`. `APP_ORIGINS` debe coincidir exactamente con la URL del navegador; varios orígenes se separan por comas.

Para probar desde un celular en la misma red, abrí `http://IP-DE-LA-PC:5173`, agregá ese origen a `APP_ORIGINS` y reiniciá el backend. El navegador accede siempre al mismo origen y Vite realiza el proxy. La reserva aparece en los otros clientes al actualizarse la agenda (cada 5 segundos o al recuperar foco).

En Windows restringido, si falla la carga de configuración de Vite:

```sh
npm run dev -- --configLoader native --port 5173 --strictPort
npm run build -- --configLoader native
```

## Producción local o servidor persistente

```sh
npm run build
npm start
```

Configurá `NODE_ENV=production`, `APP_ORIGINS=https://tu-dominio` y serví Express detrás de HTTPS. Express entrega `dist` y la API en el mismo origen. Las cookies de producción son `Secure`, `HttpOnly`, `SameSite=Strict`, con vencimiento de 8 horas renovable. Usá `TRUST_PROXY=1` sólo detrás de **un proxy controlado**, impidiendo el acceso directo al backend. Sin HTTPS no se inicia una sesión de producción en el navegador.

Las sesiones y los límites sensibles de login, creación, consulta y cancelación pública se comparten mediante MongoDB. Los contadores usan identificadores HMAC y vencimiento TTL, por lo que funcionan entre instancias. `express-rate-limit` continúa como defensa local complementaria. Las transacciones de reservas también funcionan entre instancias.

`npm run preview` sólo sirve el frontend compilado; para probar el sistema integrado usá Vite con su proxy o Express en producción.

## Organización

- `server/domain.js`: fecha/hora de Buenos Aires, validación, intervalos, tokens.
- `server/reservations.js`: disponibilidad, reservas, reintentos, cancelación, bloqueos, configuración e historial.
- `server/database.js`: conexión, valores iniciales e índices, sin sobrescribir datos ya configurados.
- `server/auth.js`, `app.js`, `env.js`: autenticación, permisos, sesiones, CSRF, rutas y entorno.
- `src/admin/`: agenda, acceso, detalle de turno y configuración; CSS limitado a `.admin-app`.
- `src/components/sections/`, `booking/`, `reservations/`: componentes públicos originales conectados a la API.
- `src/hooks/useReservations.js`: sincronización compartida de disponibilidad y precios; limpieza de listeners y temporizadores.
- `src/config/club-details.json`: personalización existente del club, utilizada también para inicializar MongoDB.
- `src/styles.css` y `src/vendor/original-runtime.js`: intactos. React 18.3.1, ReactDOM, Motion recuperado e iconos siguen utilizando el adaptador existente; no se reemplazaron bibliotecas sin una versión Motion verificable.

## Reglas y consistencia

Colecciones: `settings`, `courts`, `reservations`, `blocks`, `admins`, `sessions`, `audit`. Todos los cambios que ocupan o liberan horarios escriben primero el mismo documento de configuración **dentro de una transacción**. MongoDB reintenta los conflictos y vuelve a comprobar las superposiciones con una vista actualizada. Esto también protege frente a bloqueos parcialmente superpuestos y cambios concurrentes de horarios. Serializar las modificaciones del club es una decisión deliberada para dos canchas.

El servidor calcula precio, fecha y disponibilidad. Usa `America/Argentina/Buenos_Aires`, turnos de 90 minutos, intervalos contiguos desde apertura y un máximo de 365 días de anticipación. Los horarios pasados se rechazan. El importe se copia al reservar y no cambia al actualizar precios. La cancelación y el desbloqueo son lógicos, conservan datos e historial. La agenda incluye cancelaciones en su desplegable.

La configuración inicial conserva el funcionamiento anterior: ambas canchas de 08:00 a 23:00, todos los días, a $32.000 y $36.000. La antigua leyenda dominical de 09:00–22:00 no coincidía con los turnos realmente ofrecidos: ahora el texto muestra el horario persistido. Días habilitados, apertura, cierre y precio se configuran por cancha. Para excepciones puntuales/feriados se utilizan bloqueos; no hay calendario automático de feriados.

El cliente conserva la clave de cada intento en memoria y `sessionStorage`. No guarda reservas en `localStorage`. Ante un corte de conexión, reenviar **los mismos datos desde la misma pestaña** recupera la referencia y token ya creados. El servidor rechaza reutilizar una clave con otros datos. Los datos escritos permanecen en el formulario ante errores y conflictos. La confirmación sólo aparece después de la respuesta exitosa del servidor.

Cada reserva recibe un token aleatorio de 256 bits y un código corto de referencia. La consulta requiere el enlace privado `/#reserva=...`; **el código por sí solo no permite consultar**. El token no va en la ruta de la API ni en sus logs, se consulta mediante POST. La respuesta pública no contiene nombre, teléfono ni historial. El enlace se conserva en la URL al confirmar, permite recargar y abrir desde otro dispositivo. Quien tenga el enlace puede consultar ese resumen; no permite cancelar ni acceder al panel.

Las reservas antiguas de la demo permanecen intactas en el navegador, pero **no se importan automáticamente** como reservas reales: pueden contener conflictos o datos ficticios. Si corresponden a compromisos reales, cargalas desde el panel después de revisarlas.

## Pruebas

```sh
npm test
npm run test:backend
npm run build
```

La suite utiliza `mongodb-memory-server` con un replica set temporal real MongoDB 7.0.24 y Supertest; no requiere credenciales de producción ni toca la base del club. La primera ejecución descarga el binario oficial (aproximadamente 600 MB en Windows), requiere red y permiso para iniciar procesos locales. El binario se reutiliza desde `.mongodb-binaries/`. La base de prueba se elimina al terminar.

Se verifican reserva pública visible en agenda, concurrencia, reintentos, canchas independientes, cancelación que libera el turno, bloqueos, autenticación/CSRF/logout, reglas de fechas y horarios, conflictos al configurar, privacidad del enlace, precios históricos y lectura desde una nueva conexión. También se controla el hash del CSS/runtime y el contrato de clases/valores visuales/claves Motion del JSX público. Las exclusiones explícitas del contrato son el antiguo panel demo y su botón de borrado; la adición pública es el aviso de error del formulario.

Verificaciones realizadas en esta implementación: 13 pruebas automatizadas y compilación de producción exitosas. Navegador: creación pública y aparición en la agenda, consulta privada, cancelación, viewport móvil y escritorio. El detalle actualizado de la revisión manual y sus límites figura en `BACKEND-VALIDATION.md`.

El propietario confirmó Atlas, administrador, reservas y panel funcionando. Para una versión de prueba en Vercel, ver [despliegue de prueba en Vercel](docs/VERCEL.md). Para un servidor persistente, ver [preparación para producción](docs/PRODUCTION.md). Quedan por comprobar en el entorno publicado las cookies bajo HTTPS, los rewrites y el acceso de red desde Vercel. El formulario de contacto conserva su comportamiento anterior y no envía correo: esta etapa integra reservas, no mensajería ni pagos online.
