# Preparación para producción

Atlas, el administrador y las reservas fueron comprobados por el propietario. No hace falta reinstalar ni volver a crear el administrador. El despliegue queda pendiente de elegir alojamiento y dominio.

## Aplicación y entorno

Compilar con `npm run build` y ejecutar `npm start` desde la raíz del proyecto. Express sirve `dist` y `/api` en el mismo origen. Usar un supervisor del alojamiento para reiniciar el proceso tras una caída y conservar sus logs. Los límites sensibles usan contadores transaccionales compartidos en MongoDB; el limitador en memoria de Express queda como defensa complementaria de cada instancia.

Configurar en el entorno privado del alojamiento:

- `NODE_ENV=production`.
- `PORT`: puerto interno asignado al servicio.
- `APP_ORIGINS`: origen HTTPS exacto del dominio público, sin ruta ni barra final.
- `MONGODB_URI`, `MONGODB_DATABASE` y, si el entorno lo necesita, `MONGODB_DNS_SERVERS`.
- Conservar `SESSION_SECRET` y especialmente `TOKEN_SECRET`: cambiar este último impide recuperar los enlaces privados cifrados existentes. Definir además un `RATE_LIMIT_SECRET` independiente de 32 bytes hexadecimales; si falta, la aplicación usa `TOKEN_SECRET` con separación por propósito.
- Quitar `ADMIN_EMAIL` y `ADMIN_PASSWORD` del entorno habitual del servicio una vez creado el administrador.

No incorporar `.env` al artefacto público ni a logs. Conservar los secretos en el almacén privado del alojamiento.

## HTTPS y proxy

Terminar TLS en el proxy del alojamiento y redirigir HTTP a HTTPS. El proxy debe reenviar a Express tanto la web como `/api`, conservando `Host` e informando `X-Forwarded-Proto` correctamente. Usar `TRUST_PROXY=1` sólo cuando haya exactamente un proxy controlado delante de Express; impedir el acceso público directo al puerto interno. Una topología diferente requiere adaptar explícitamente esta configuración antes de publicar.

Las cookies administrativas ya se emiten con `Secure`, `HttpOnly` y `SameSite=Strict` en producción. No desactivar `Secure` para resolver un proxy mal configurado. No almacenar en caché las respuestas de `/api` ni registrar cuerpos de formularios, tokens o credenciales.

## Monitoreo

- `GET /api/health/live`: HTTP 200 si Express puede responder. Usarlo para detectar un proceso que dejó de responder; no depende de Atlas.
- `GET /api/health`: HTTP 200 y `{ "ok": true }` cuando el ping a MongoDB funciona; HTTP 503 y `{ "ok": false }` si falla. El driver limita la operación a 3 segundos. Usarlo para disponibilidad y alertas, evitando reinicios continuos ante una caída de Atlas.

Ambas rutas son públicas, no crean sesiones y no exponen nombres de bases, credenciales ni errores internos. Mantener una frecuencia moderada de sondeo, por ejemplo cada 30 segundos.

## Publicación y recuperación pendientes

Una vez elegido el alojamiento, comprobar allí el certificado HTTPS, las cookies administrativas, los encabezados del proxy y el reinicio supervisado. Estas comprobaciones corresponden al despliegue nuevo, no repiten la validación de reservas ya completada.

Definir una política de respaldos de Atlas con retención acorde al club. Antes de considerar completa la recuperación, restaurar un respaldo en una base aislada y verificar allí reservas, configuración e historial. Nunca ensayar una restauración sobre la base activa. Custodiar `TOKEN_SECRET` por separado junto con el procedimiento de recuperación.

Para revertir una publicación, conservar el artefacto anterior y sus versiones de dependencias; no borrar ni reinicializar la base. Esta etapa no introduce migraciones de datos.
