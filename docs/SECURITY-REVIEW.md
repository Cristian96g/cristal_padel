# Revisión de seguridad — etapas 1 y SEC-06

Fecha: 27 de noviembre de 2026

Alcance: React/Vite, Express, MongoDB y configuración de Vercel del repositorio.

Entorno de prueba: código local, un replica set MongoDB 7.0.24 efímero de `mongodb-memory-server` y el borde autenticado del Preview de la rama `security-hardening`. No se consultó, escaneó ni modificó producción, Atlas real ni datos reales.

Esta revisión identifica controles y riesgos observables en el código. No demuestra seguridad absoluta ni cumplimiento integral de OWASP ASVS. Se usaron como guía [OWASP ASVS 5.0](https://asvs.owasp.org/), [OWASP API Security](https://owasp.org/www-project-api-security/), [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/), las [recomendaciones de seguridad de Express](https://expressjs.com/en/advanced/best-practice-security/), la [configuración de Vercel](https://vercel.com/docs/project-configuration/vercel-json) y la documentación vigente de [seguridad de MongoDB](https://www.mongodb.com/docs/manual/security/).

## Inventario y límites de confianza

```text
Navegador público o administrador
  └─ HTTPS y mismo origen
      ├─ archivos estáticos React/Vite servidos por Vercel
      └─ /api → función Vercel → Express
             ├─ sesiones, intentos de login y datos → MongoDB Atlas
             └─ secretos de sesión y tokens → variables privadas de Vercel
```

El frontend público también carga imágenes fijas de Unsplash y un mapa fijo de Google. El token privado permanece en el fragmento `#reserva=...`, que no forma parte de la petición HTTP, y la consulta se envía por `POST` en JSON. No hay analítica en el código revisado.

| Superficie      | Rutas o datos                                      | Control principal                                                                                          |
| --------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Salud           | `GET /api/health`, `/api/health/live`              | Respuesta mínima, sin sesión ni detalle de error                                                           |
| Disponibilidad  | `GET /api/availability`                            | Fechas y cantidad validadas, máximo 31 días por consulta                                                   |
| Reserva pública | `POST /api/reservations`                           | Validación y precio en servidor, transacción, conflictos, idempotencia y límite compartido                 |
| Acceso privado  | `POST /api/reservations/lookup`, `/cancel`         | Token aleatorio de 256 bits; el código corto no autentica; límite compartido por IP y señal HMAC del token |
| Autenticación   | `GET /api/auth/session`, `POST /login`, `/logout`  | scrypt, sesión MongoDB, CSRF, origen exacto y cookie segura                                                |
| Administración  | Todo `/api/admin/*`                                | Sesión y rol `admin` antes de las rutas; CSRF para escrituras                                              |
| Datos sensibles | Teléfono, nombre, notas, pagos, auditoría y tokens | Proyecciones públicas explícitas; notas, asistencia, actores y movimientos quedan en administración        |

Las escrituras de agenda, pagos, recurrencias y reprogramaciones usan transacciones. Los valores monetarios nuevos se guardan como enteros en unidades mínimas. Las consultas MongoDB se construyen en el servidor; la búsqueda escapa expresiones regulares y los cuerpos no se asignan directamente a documentos.

## Hallazgos confirmados y correcciones

### SEC-01 — Vite vulnerable en desarrollo — Alta — Corregida

- **Evidencia:** `npm audit` detectó avisos altos que afectan Vite 7.2.2, incluidos lectura arbitraria de archivos y bypass del control de archivos del servidor de desarrollo. El script de desarrollo escucha en `0.0.0.0`, por lo que el riesgo no era puramente teórico en una red local.
- **Escenario:** una persona con acceso de red al servidor Vite de desarrollo intenta leer archivos fuera de los permitidos.
- **Impacto:** posible exposición de código o archivos locales, incluidos secretos si el entorno de desarrollo fuera alcanzable.
- **Corrección:** Vite se actualizó a 7.3.8 en `package.json` y el lockfile. No se usó `npm audit fix --force`.
- **Comprobación:** `npm audit` informa cero vulnerabilidades conocidas y el build de producción termina correctamente.

### SEC-02 — límite de login local a una instancia — Alta — Corregida

- **Evidencia previa:** `express-rate-limit` almacenaba los contadores en memoria. Reinicios, instancias paralelas o regiones distintas de Vercel no compartían el límite y sólo se consideraba la IP.
- **Escenario reproducido localmente:** dos instancias de Express, conectadas a la misma base, alternaban intentos contra la misma cuenta.
- **Impacto:** aumentaba la cantidad de intentos posibles contra el acceso administrativo.
- **Corrección:** `server/auth.js` y `server/shared-rate-limit.js` aplican ventanas compartidas en MongoDB por combinación cuenta/IP y por IP. Los identificadores sensibles usan HMAC-SHA-256 con un secreto privado y separación por propósito; no se guarda email, contraseña ni IP en claro. Un SHA-256 simple no se considera anonimización suficiente para valores de baja entropía. El bloqueo es temporal y los documentos vencen mediante índices TTL. Los mensajes no distinguen una cuenta existente de una inexistente.
- **Límite:** el contador de aplicación complementa, pero no reemplaza, reglas de borde y monitoreo de abuso distribuido.

### SEC-03 — sesión activa renovable sin máximo absoluto — Media — Corregida

- **Evidencia previa:** la cookie y el documento de sesión tenían ocho horas renovables, pero una sesión con actividad podía continuar indefinidamente.
- **Escenario:** una cookie administrativa sustraída se mantiene activa mediante peticiones periódicas.
- **Impacto:** ampliaba la ventana de uso de una sesión comprometida.
- **Corrección:** `server/auth.js:10-11,63-70,137-140,164-168,210` conserva ocho horas de inactividad y agrega un máximo absoluto de 24 horas validado por el servidor. El login sigue regenerando el ID y el logout destruye el documento de MongoDB.
- **Comprobación:** una sesión funciona antes del límite, vence exactamente al alcanzar 24 horas y obtiene una sesión anónima nueva.
- **Efecto de la actualización:** las sesiones creadas por una versión anterior no tienen la marca de inicio confiable y deberán iniciar sesión nuevamente una vez.

### SEC-04 — HTML estático sin las cabeceras de Helmet — Media — Corregida parcialmente

- **Evidencia previa:** Express aplicaba Helmet a `/api` y al servidor local, pero Vercel entrega el frontend estático sin atravesar ese middleware.
- **Escenario:** la página podía ser embebida por otro sitio y no enviaba una política de referencias explícita en el HTML estático.
- **Impacto:** clickjacking y menor defensa en profundidad ante inyección o carga de recursos inesperados.
- **Corrección:** `vercel.json:8-27` agrega `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `nosniff`, HSTS, Permissions Policy y CSP en modo `Report-Only`. La CSP no permite `unsafe-eval` ni comodines y sólo declara los recursos usados actualmente.
- **Pendiente:** observar la consola y recursos reales en un Preview antes de convertir la CSP en obligatoria. HSTS no incluye `includeSubDomains` ni `preload` hasta conocer todos los subdominios del dominio definitivo.

### SEC-05 — posible caché de respuestas privadas en capas intermedias — Media — Corregida

- **Evidencia previa:** la API enviaba `Cache-Control: no-store`, pero no expresaba la misma intención en las cabeceras específicas del CDN.
- **Impacto:** una configuración futura incorrecta del CDN podía aumentar el riesgo de cachear respuestas privadas.
- **Corrección:** `server/app.js:47-51` añade `CDN-Cache-Control: no-store` y `Vercel-CDN-Cache-Control: no-store` a toda la API. La rotación del enlace ya tenía además `private` y `no-store`.

### SEC-06 — límites públicos locales a una instancia — Alta — Corregida

- **Evidencia previa:** creación, consulta y cancelación usaban el almacén en memoria de `express-rate-limit`; instancias distintas no compartían contadores.
- **Corrección:** `server/shared-rate-limit.js` mantiene contadores de ventana fija y decisiones de reintento en MongoDB. Todos los contadores de una solicitud se actualizan dentro de una transacción con escritura `majority`, por lo que dos instancias comparten la misma decisión. La creación combina IP y teléfono normalizado; lookup y cancelación combinan IP y token privado. Sólo persisten HMAC con secreto: nunca el teléfono, IP o token completo.
- **Idempotencia:** creación y cancelación ligan la decisión a clave de idempotencia y contenido mediante HMAC. Repetir exactamente la solicitud recupera la decisión sin sumar contadores ni crear una reserva adicional. Una clave reutilizada con otro contenido no comparte esa decisión y la validación de reservas conserva su conflicto `409`.
- **Retención y métricas:** `rateLimitCounters` guarda solamente operación, dimensión, cantidad y tiempos; vence una ventana después del cierre. `rateLimitCharges` conserva durante 48 horas una decisión permitida para reintentos; una denegada deja de aplicarse al terminar su ventana y vence como máximo una hora después. Ambos tienen TTL; MongoDB puede borrar físicamente un documento poco después de su vencimiento, mientras que la lógica deja de usarlo inmediatamente.
- **Fallo del almacén:** las tres operaciones públicas responden `503` antes de consultar o escribir reservas cuando MongoDB no confirma el límite. Las rutas administrativas no atraviesan ese middleware. Un límite excedido responde `429`, incluye `Retry-After` y un mensaje legible. El frontend no reintenta automáticamente estas operaciones y mantiene sus estados/formularios actuales.
- **IP y proxy:** la clave usa `req.ip`, validada como IPv4/IPv6, y no lee directamente `X-Forwarded-For`. `trust proxy = 1` sólo se activa en Vercel o con `TRUST_PROXY=1`; fuera de Vercel esa opción requiere exactamente un proxy controlado. Vercel documenta que sobrescribe la cabecera recibida, pero esto debe verificarse en Preview.
- **Límites:** el teléfono no está verificado y sólo agrega fricción temporal; no autentica ni genera bloqueos permanentes. Los límites reducen abuso de una fuente, pero no prueban identidad ni eliminan ataques distribuidos.

#### Umbrales iniciales configurables

Estos valores son **provisionales** y no están calibrados con tráfico real. Cada máximo y ventana se configura con las variables indicadas en `.env.example`.

| Operación         | Señal                | Máximo |    Ventana |
| ----------------- | -------------------- | -----: | ---------: |
| Crear reserva     | IP                   |     10 |     1 hora |
| Crear reserva     | teléfono normalizado |      5 |   24 horas |
| Consultar reserva | IP                   |     30 | 15 minutos |
| Consultar reserva | token privado        |     10 | 15 minutos |
| Cancelar reserva  | IP                   |     10 | 15 minutos |
| Cancelar reserva  | token privado        |      5 | 15 minutos |

`RATE_LIMIT_SECRET` admite un secreto hexadecimal independiente de 32 bytes. Para compatibilidad, si está vacío se usa `TOKEN_SECRET` con separación criptográfica por propósito; en producción se recomienda establecer uno distinto. Ninguna variable `RATE_LIMIT_*` se expone mediante el prefijo público de Vite.

## Variables de entorno

Ningún secreto debe llevar el prefijo `VITE_`, guardarse en Git o copiarse entre Preview y producción. Para un Preview controlado se requiere una base de prueba independiente y secretos exclusivos de ese entorno.

| Variable                                           | Requisito y valor predeterminado                                                                                                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MONGODB_URI`                                      | Obligatoria. URI del usuario de Atlas de prueba, con permisos mínimos sobre la base de prueba. No tiene valor predeterminado.                                                                                            |
| `MONGODB_DATABASE`                                 | Opcional; predeterminado `cristal_padel`. En Preview debe definirse explícitamente con el nombre de la base aislada de prueba.                                                                                           |
| `SESSION_SECRET`                                   | Obligatoria, mínimo 32 caracteres. Generar un valor hexadecimal aleatorio con el comando indicado debajo.                                                                                                                |
| `TOKEN_SECRET`                                     | Obligatoria: exactamente 32 bytes expresados como 64 caracteres hexadecimales. Cifra los accesos privados y debe conservarse estable dentro del entorno.                                                                 |
| `RATE_LIMIT_SECRET`                                | Opcional: 32 bytes hexadecimales. Se recomienda definirlo de forma independiente; si falta usa `TOKEN_SECRET` con separación por propósito.                                                                              |
| `APP_ORIGINS`                                      | Orígenes exactos separados por coma. Para local es obligatorio proporcionar al menos uno; Vercel agrega automáticamente sus URLs conocidas. Agregar el dominio de Preview si no coincide con esas variables automáticas. |
| `MONGODB_DNS_SERVERS`                              | Opcional y vacío por defecto. Sólo para desarrollo con resolución DNS problemática; no forzar DNS públicos en Vercel.                                                                                                    |
| `PORT`                                             | Opcional; predeterminado `3001` en ejecución local.                                                                                                                                                                      |
| `NODE_ENV`                                         | Opcional localmente; Vercel determina el entorno de ejecución.                                                                                                                                                           |
| `TRUST_PROXY`                                      | Opcional; predeterminado desactivado localmente y activado en Vercel. Sólo usar `1` detrás de un proxy controlado.                                                                                                       |
| `RATE_LIMIT_*_MAX` y `RATE_LIMIT_*_WINDOW_SECONDS` | Opcionales. Usan los umbrales provisionales de la tabla anterior y deben ser enteros positivos.                                                                                                                          |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                    | Sólo para ejecutar deliberadamente `npm run admin:create`; no son necesarias para servir la aplicación y deben quitarse luego. No se ejecuta creación de administradores durante el build.                               |

Generar cada secreto hexadecimal sin imprimir ni reutilizar otro valor del entorno:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Ejecutar el comando por separado para `SESSION_SECRET`, `TOKEN_SECRET` y, de manera recomendada, `RATE_LIMIT_SECRET`. Cargar cada resultado directamente en la configuración del entorno correspondiente de Vercel; no pegarlo en archivos versionados ni en documentación.

### SEC-08 — CSP en Preview — Media — Validación bloqueada por acceso y aislamiento no comprobado

- **Estado de Git revisado:** `security-hardening` parte de `fcb569c`, que ya contiene el cambio de galería en `src/config/gallery.js`; no hay stash ni otra rama remota con trabajo de galería pendiente. La corrección posterior del modal móvil estaba sólo en el árbol de trabajo al retomar SEC-08 y se conserva separada de `main`. La rama remota de seguridad estaba en `f50dcf6`; `main` continúa en `fcb569c` sin los cambios de seguridad.
- **Preview preparado:** el alias de la rama es `https://cristal-padel-git-security-hardening-cristian96gs-projects.vercel.app`. Deployment Protection permanece activo. El 27-11-2026 un nuevo intento llegó correctamente al login de Vercel y luego al login OAuth de GitHub, pero el navegador de prueba no tenía una sesión autorizada ni credenciales guardadas. No se desactivó la protección ni se solicitaron secretos.
- **Protección observada:** en la comprobación anterior tanto `/` como `/api/health/live` respondieron `302` hacia el login de Vercel. La respuesta del borde incluyó `Cache-Control: no-store, max-age=0`, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` y `X-Frame-Options: DENY`. El reintento actual confirma que la protección sigue exigiendo autenticación.
- **Alcance de esa evidencia:** esas cabeceras pertenecen a Vercel Deployment Protection, no al HTML ni a Express. No permiten confirmar las cabeceras configuradas por la aplicación, cookies, caché privada, CSP real o recorridos del navegador detrás de la autenticación.
- **Aislamiento todavía no demostrado:** no se pudo entrar al panel para comparar de forma segura los entornos. Falta confirmar que Preview tenga (1) `MONGODB_DATABASE` con un nombre de prueba explícito, (2) una `MONGODB_URI` cuyo usuario Atlas tenga permisos sólo sobre esa base, y (3) valores exclusivos de Preview y distintos de Production para `SESSION_SECRET`, `TOKEN_SECRET` y `RATE_LIMIT_SECRET`. También falta confirmar una cuenta administradora creada únicamente en esa base de prueba. No hace falta comunicar ningún valor: alcanza con completar el login autorizado y verificar en las consolas los ámbitos y la separación.
- **Escrituras evitadas:** como el aislamiento no está confirmado, no se crearon reservas, no se consultaron tokens de prueba, no se generaron PDFs y no se ejecutaron login/logout ni operaciones administrativas contra el despliegue.
- **Verificación local vigente:** la prueba de despliegue confirma la declaración de `Referrer-Policy`, `nosniff`, `DENY`, HSTS, Permissions Policy y `Content-Security-Policy-Report-Only`; la política no contiene `unsafe-eval` ni `default-src *`. Las pruebas locales de sesión confirman cookie `Secure`, `HttpOnly`, `SameSite=Strict`, sin `Domain`, y las tres cabeceras `no-store` de la API. Esto no reemplaza observar las respuestas reales detrás de Deployment Protection.
- **Decisión:** `Content-Security-Policy-Report-Only` se mantiene. La CSP obligatoria sólo se habilitará después de acceder al Preview actual y recorrer portada, galería, reserva, consulta privada, PDF y administrador, clasificando cada violación por la URL que la originó. No se agregan comodines, `unsafe-eval` ni excepciones para extensiones o herramientas de Vercel.
- **Acción manual exacta para continuar:** iniciar sesión en Vercel en el navegador autorizado; revisar los destinos Preview/Production de las seis variables anteriores y el rol del usuario en Atlas sin copiar sus valores al chat; confirmar que el administrador pertenece a la base Preview. Con esa sesión abierta se pueden completar las comprobaciones de sólo lectura y, recién después de confirmar el aislamiento, los recorridos que escriben datos de prueba.

No se confirmó ninguna vulnerabilidad crítica en esta etapa.

## Controles existentes verificados en código

- Contraseñas con scrypt, salt aleatorio, longitud de 12 a 200 caracteres y comparación constante (`server/auth.js`). No existen credenciales predeterminadas.
- Mensaje de login uniforme y cálculo scrypt ficticio para cuentas inexistentes.
- Regeneración de sesión al autenticar, destrucción al salir, sesión compartida en MongoDB y cookie `Secure`, `HttpOnly`, `SameSite=Strict`, sin `Domain` amplio.
- Orígenes exactos para toda escritura y token CSRF para login y operaciones administrativas por cookie.
- Autorización administrativa antes de todas las rutas `/api/admin`; métodos no definidos terminan en 404 después de autenticación.
- Tokens privados generados con 32 bytes aleatorios, consultados como hash, rotados atómicamente y omitidos de listados, auditoría y logs. El código corto no autentica.
- Consultas privadas mediante POST, respuestas `no-store` y resumen público sin nombre, teléfono, notas, asistencia, actores ni historial administrativo.
- Validación de IDs, fechas, cancha, horario, duración, importes, revisiones, tamaños de lote, recurrencia, búsqueda y paginación.
- Atomicidad e idempotencia ligadas a actor y contenido en operaciones administrativas; la creación pública liga la clave al contenido y no devuelve otra solicitud con la misma clave.
- Errores 5xx genéricos y logs limitados a nombre/código; el diagnóstico de arranque sanitiza URI y credenciales.
- `.env` y sus variantes están ignorados; el build no genera sourcemaps públicos. El barrido por patrones del historial sólo encontró credenciales ficticias de pruebas y no reemplaza un escáner de entropía dedicado.

## Riesgos abiertos y próximos lotes

| ID     | Tipo                           | Prioridad | Evidencia o hipótesis                                                                                                                                                                                    | Próxima acción                                                                                                                                                                                                        |
| ------ | ------------------------------ | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-07 | Riesgo de cadena de suministro | Media     | `src/vendor/original-runtime.js` incorpora React 18.3.1, Motion e iconos sin metadatos completos de versión. `npm audit` no inspecciona ese código.                                                      | Recuperar versiones exactas desde artefactos de origen o sustituir el runtime sólo con equivalencia visual comprobada; revisar avisos de esas versiones.                                                              |
| SEC-08 | Defensa parcial                | Media     | Deployment Protection sigue activo, pero el navegador autorizado se detuvo en el login OAuth y no se pudo demostrar que Preview usa base, usuario y secretos aislados. La CSP continúa en `Report-Only`. | Completar el login autorizado y confirmar en Vercel/Atlas el aislamiento indicado; después recorrer portada, galería, reserva, consulta, PDF y administrador, clasificar violaciones y activar CSP sólo si todo pasa. |
| SEC-09 | Crecimiento operativo          | Media     | Sesiones tienen TTL, pero `adminOperations` e idempotencia no tienen una retención formal. Auditoría sí debe conservarse.                                                                                | Definir por separado retención de reintentos y auditoría; probar que una limpieza no rompe reintentos ni rotaciones de acceso antes de agregar TTL.                                                                   |
| SEC-10 | Acceso administrativo          | Media     | No existen MFA ni recuperación administrativa autoservicio.                                                                                                                                              | Evaluar MFA WebAuthn/TOTP y un procedimiento de recuperación con verificación fuera de banda. Requiere diseño y custodia de factores de recuperación.                                                                 |
| SEC-11 | Hipótesis de operación         | Media     | No se observaron usuarios reales, alertas ni patrones de reservas falsas.                                                                                                                                | Revisar métricas sanitizadas y entrevistas con el encargado antes de ajustar límites o fricción. No registrar tokens ni teléfonos completos.                                                                          |

## Matriz de pruebas

| Caso                                            | Resultado                                                                                                            | Entorno                                                       |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Fallos de login alternados entre dos instancias | Aprobado; al agotar la ventana ambas devuelven 429 con `Retry-After`                                                 | Dos apps Supertest, mismo MongoDB efímero                     |
| Cuenta existente frente a inexistente           | Aprobado; mismo estado y mensaje                                                                                     | Supertest y MongoDB efímero                                   |
| Creación concurrente entre dos instancias       | Aprobado; con máximo uno, una solicitud crea y la otra recibe 429                                                    | Dos apps Supertest, mismo MongoDB efímero                     |
| Reintento con la misma clave y contenido        | Aprobado; devuelve la misma reserva sin sumar una penalización ni duplicar                                           | Dos apps Supertest, mismo MongoDB efímero                     |
| Señal de teléfono normalizada                   | Aprobado; formatos equivalentes comparten el límite aunque cambie la IP                                              | Proxy controlado simulado y MongoDB efímero                   |
| Lookup y cancelación                            | Aprobado; límites independientes, 429 y `Retry-After`; la cancelación reintentada conserva resultado                 | Dos apps Supertest, mismo MongoDB efímero                     |
| Datos del limitador                             | Aprobado; no contiene email, contraseña, teléfono, token ni IP en claro                                              | Inspección de las dos colecciones en MongoDB efímero          |
| Vencimiento del límite temporal                 | Aprobado; vuelve a permitir un intento tras la ventana                                                               | Reloj inyectado, MongoDB efímero                              |
| Fallo del almacén compartido                    | Aprobado; creación pública 503 sin escribir, login válido y agenda administrativa siguen operativos                  | Fallo inyectado y MongoDB efímero                             |
| Expiración absoluta de sesión                   | Aprobado; acceso administrativo 401 al cumplir 24 horas                                                              | Supertest, sesión MongoDB                                     |
| Cookie de producción                            | Aprobado; `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, sin `Domain`                                            | Supertest con proxy HTTPS simulado                            |
| Caché de API                                    | Aprobado; tres cabeceras `no-store`                                                                                  | Supertest local                                               |
| Cabeceras estáticas declaradas                  | Aprobado; política sin `unsafe-eval` ni `default-src *`                                                              | Prueba de `vercel.json`                                       |
| Borde del Preview                               | Aprobado parcialmente; `/` y health redirigen al login con `no-store`, HSTS y `DENY`                                 | Vercel Deployment Protection, no la aplicación                |
| Dependencias npm                                | Aprobado; cero avisos conocidos tras actualizar Vite                                                                 | Registro npm, 26-11-2026                                      |
| Build Vite de producción                        | Aprobado                                                                                                             | Node local; sin conexión a datos reales                       |
| Acceso anónimo, CSRF, NoSQL y privacidad        | Cubierto por la suite de backend existente; se vuelve a ejecutar en esta etapa                                       | MongoDB efímero                                               |
| HTML, API, CSP, cookies y recorridos en Preview | No verificado: el acceso se detuvo en el login OAuth y la separación de base, usuario y secretos no pudo demostrarse | Pendiente de sesión autorizada y confirmación del aislamiento |
| Reglas Atlas, roles, MFA y backups              | No verificable desde el repositorio                                                                                  | Pendiente manual en las consolas                              |

## Configuración manual pendiente

| Servicio               | Acción                                                                                                                                                                                                                                                                                                                                                                             | Estado                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Atlas                  | Usuario exclusivo con `readWrite` sólo sobre la base de la aplicación; no usar roles de administración                                                                                                                                                                                                                                                                             | Pendiente de verificar                           |
| Atlas                  | Separar desarrollo, prueba y producción. Los Preview no deben recibir la base ni secretos de producción                                                                                                                                                                                                                                                                            | Pendiente de verificar                           |
| Atlas                  | Retirar `0.0.0.0/0` cuando exista egreso estable. Si se mantiene temporalmente, usar usuario mínimo y contraseña única; Atlas advierte que `/0` permite acceso desde cualquier red ([documentación](https://www.mongodb.com/docs/atlas/security/ip-access-list/))                                                                                                                  | Pendiente de verificar                           |
| Atlas                  | Confirmar backup disponible según el plan y restaurar una copia en un cluster/base aislada ([opciones por plan](https://www.mongodb.com/docs/atlas/backup-restore-cluster/))                                                                                                                                                                                                       | Pendiente de verificar                           |
| Vercel                 | Iniciar sesión mediante el acceso autorizado y confirmar que Preview use `MONGODB_DATABASE` de prueba, usuario Atlas limitado y valores distintos de Production para `SESSION_SECRET`, `TOKEN_SECRET` y `RATE_LIMIT_SECRET`; luego observar CSP. No comunicar valores por chat                                                                                                     | Bloqueado en login OAuth y aislamiento pendiente |
| Vercel                 | Evaluar reglas WAF complementarias para las tres rutas: primero observar/loguear y después bloquear o limitar según tráfico ([reglas WAF](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules)). No hay reglas WAF declaradas en este repositorio ni se verificó su activación. Confirmar en el proyecto qué acciones y cuotas ofrece el plan real antes de diseñarlas | Pendiente; no marcada como activa                |
| Vercel                 | Confirmar que `x-forwarded-for` conserve la IP de cliente. Vercel documenta que sobrescribe esa cabecera para evitar spoofing; fuera de Vercel, `TRUST_PROXY=1` sólo es válido detrás de un único proxy controlado ([cabeceras](https://vercel.com/docs/headers/request-headers))                                                                                                  | Pendiente en despliegue                          |
| GitHub, Vercel y Atlas | Activar MFA, revisar miembros y aplicar privilegio mínimo                                                                                                                                                                                                                                                                                                                          | Pendiente de verificar                           |
| GitHub                 | Proteger `main`, exigir build/pruebas y agregar revisión periódica de dependencias con permisos de workflow mínimos                                                                                                                                                                                                                                                                | Pendiente; no hay workflows en el repositorio    |
| Operación              | Alertas de errores, salud, consumo y presupuesto sin registrar cuerpos, cookies, tokens ni teléfonos                                                                                                                                                                                                                                                                               | Pendiente según el plan disponible               |

`main` conserva la versión anterior de seguridad. No se ejecutaron migraciones, creación de administradores, escaneos activos, escrituras en el Preview ni operaciones sobre Atlas real.
