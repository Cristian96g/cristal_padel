# Validación de la primera etapa del backend

## Bloqueo individual y paginación administrativa

Formulario unificado con Fecha, Cancha, Desde editable, Hasta, resumen y Motivo. Validación local de orden de horas; el servidor conserva la autoridad sobre apertura, días habilitados y conflictos. Cliente exclusivo del bloqueo distingue conexión/timeout, respuesta no JSON, validación y conflicto; no se modificó el cliente público.

Diagnóstico: el cliente compartido anterior ejecuta `response.json()` antes de comprobar HTTP y convierte cualquier fallo de parseo en el mismo aviso de conexión. La API local respondió HTTP 200 al consultar su salud; no había registros históricos disponibles del fallo informado. No se atribuye ese incidente a una causa de red o MongoDB sin evidencia.

En una base temporal, la interfaz envió `start:930,duration:180` sobre una reserva de 17:00 a 18:30 y recibió HTTP 409; `start:420,duration:60` recibió HTTP 400 por apertura; `start:945,duration:60` recibió HTTP 201, mostrando éxito y actualizando la agenda. Se revisaron las peticiones y estados en el registro temporal, conservando campos tras error. No se modificaron datos reales del club.

Paginador compartido arriba y abajo: cinco inicios por página sobre el eje horario de ambas canchas, manteniendo todos los turnos cuando difieren sus aperturas. Pruebas de navegador: teclado, página 2 conservada después de bloquear, reservar y cerrar detalle; fecha nueva vuelve a página 1. Revisado en escritorio 1440 × 1000 y móvil 390 × 844, incluyendo ausencia de selectores duplicados al bloquear.

`node --test tests/admin-block-pagination.test.js tests/preservation.test.js`: 7 pruebas aprobadas. `npm run build -- --configLoader native`: correcto. Sin cambios en web pública, Motion, endpoints ni selección múltiple. El incidente histórico exacto no se reprodujo; los errores observados de validación y conflicto se comunicaron correctamente.

## Diseño y experiencia del administrador

Se reorganizó exclusivamente `src/admin/`: navegación Agenda, Reservas, Horarios y precios, Bloqueos e Historial; agenda principal por cancha; accesos a reserva manual y bloqueo individual; detalle en diálogo lateral, a pantalla completa en móvil. Se reutilizan las variables visuales públicas y el runtime Motion con transiciones breves y preferencia de movimiento reducido. Historial muestra los movimientos reales por reserva del día seleccionado, no un registro global inventado.

Revisión de interfaz con Express y MongoDB temporal, sin modificar Atlas: escritorio 1440 × 1000 y móvil 390 × 844; acceso, reserva manual, listado, cancelación confirmada, historial, bloqueo y desbloqueo individual, estado vacío, conflicto con datos conservados y guardado de precios. Escape restaura foco y scroll; sin desborde horizontal en móvil. Compilación de producción y las dos pruebas de preservación pública aprobadas. CSS y runtime públicos permanecen idénticos; no se cambiaron endpoints ni reglas del servidor.

Límites: viewport móvil emulado, sin teléfono físico; no se midieron animaciones cuadro a cuadro ni se probó el cambio de preferencia de movimiento reducido desde el sistema operativo. Despliegue y acciones múltiples quedan fuera de esta etapa.

## Estado actualizado por el propietario

El propietario confirmó que completó Atlas, creó el administrador y probó reservas y panel correctamente. Esto resuelve el pendiente de autenticación descrito en el diagnóstico histórico siguiente; no se repitieron esas verificaciones.

## Preparación para producción

Se separaron liveness y readiness, con ping limitado a 3 segundos, respuesta 503 ante fallos y sin detalles internos. Guía de despliegue: `docs/PRODUCTION.md`. Falta elegir alojamiento y dominio para aplicar HTTPS y comprobar el entorno publicado.

Validación de esta etapa: `node --test tests/health.test.js tests/preservation.test.js`, 5 pruebas aprobadas; `node --check server/app.js`, correcto. Los fallos de base se simularon, sin conectar a Atlas ni repetir reservas reales. CSS, runtime y contrato visual/Motion siguen conservados. No se comprobó todavía un despliegue HTTPS.

## Actualización histórica: DNS opcional para Atlas

Se agregó `MONGODB_DNS_SERVERS`, compartido por el servidor, `admin:create` y `db:check`. La configuración cubre `node:dns` y `node:dns/promises`, utilizados por el driver instalado para SRV/TXT. La suite completa pasó con 14 pruebas.

La comprobación real mediante `npm run db:check`, con acceso de red habilitado y los DNS indicados, llegó a Atlas sin reproducir `querySrv ECONNREFUSED`. Atlas rechazó la autenticación con `MongoServerError`, código `8000`. El ping no pudo completarse: queda revisar las credenciales del usuario de base de datos y su codificación en la URI. No se imprimieron credenciales ni se modificaron datos.

## Automatizada

`npm test`: 13 pruebas aprobadas. MongoDB 7.0.24 real en un replica set temporal de un nodo, iniciado por mongodb-memory-server; Supertest para las rutas HTTP.

- Reserva pública visible en agenda autenticada y lectura desde otra conexión a MongoDB.
- Dos solicitudes simultáneas: una creación y un conflicto, un único documento.
- Reintentos simultáneos y posteriores: misma referencia/token, sin duplicados; rechazo de una clave reutilizada con otro contenido.
- Misma franja en canchas diferentes.
- Cancelación que libera disponibilidad, conserva documento y registra autor/motivo.
- Bloqueos parciales que impiden reservar, rechazo de bloqueos superpuestos y desbloqueo.
- Endpoints administrativos sin sesión, CSRF, cierre de sesión y consulta pública sin datos personales.
- Fechas inválidas/pasadas, horario y duración inválidos, zona horaria y validación de jugador.
- Conflictos al cambiar horarios; nuevos precios calculados en servidor sin alterar importes anteriores.
- Disponibilidad frontend derivada del servidor; conservación de claves de intentos pendientes y liberación tras respuesta reconocida.
- CSS/runtime originales idénticos por SHA-256; contrato público de clases, estilos, claves e identificadores Motion. Excepciones explícitas en `tests/backend-contract-adjustments.json`: eliminación del panel/reset de demo y adición del mensaje de error.

`npm run build -- --configLoader native`: compilación de producción aprobada.

## Navegador

Revisión sobre Vite y Express conectados a otra base MongoDB temporal. Se usaron exclusivamente jugadores y administrador de prueba; ninguna credencial predeterminada forma parte de la aplicación entregada.

- Portada y próximo horario consultan la disponibilidad compartida; al reservar se actualiza el próximo turno.
- Recorrido de selección de cancha/horario, formulario, confirmación recibida del servidor y consulta mediante token privado.
- Reserva pública visible en el panel con jugador, teléfono, importe y referencia.
- Reserva desde viewport móvil de 390 × 844; consulta conservada después de una recarga mediante el enlace privado.
- Cierre del modal: sin diálogo activo y sin estilos residuales de bloqueo del scroll en el body.
- Galería: apertura y cierre, sin modificar sus componentes, imágenes ni animaciones.
- Inicio de sesión, agenda por cancha, navegación de fecha y reserva manual.
- Cancelación con confirmación: horario libre e historial conservado.
- Bloqueo y desbloqueo desde el panel.
- Conflicto reproducido con dos clientes: se bloqueó una franja mientras el cliente público completaba el formulario; la confirmación mostró alternativas. Al elegir otra cancha se conservaron nombre y teléfono (comprobados visualmente).
- Configuración: un cambio de apertura incompatible fue rechazado mostrando referencias, fechas y horarios afectados; el valor propuesto permaneció editable. Los campos nativos de fecha/hora/precio se sincronizan con `onInput` para que el runtime recuperado procese correctamente los cambios.
- Panel y consulta pública revisados en escritorio y móvil; viewport móvil sin desborde horizontal.

La inspección visual fue manual y se complementó con el contrato de código. No se realizó una comparación de píxeles automatizada ni medición cuadro a cuadro de las animaciones. Se conservaron CSS, bibliotecas y parámetros Motion, incluidas las claves y el tiempo mínimo de transición del envío.

## Pendiente del entorno definitivo

- Verificar desde un teléfono físico y otro navegador independiente: sólo estaba disponible el navegador integrado. Se probaron varias pestañas y clientes HTTP independientes, además de una conexión nueva a MongoDB.
- Verificar HTTPS, proxy, cookies Secure, configuración de red, reinicio del servicio y respaldo/restauración de la base productiva.
- El reintento se comprobó mediante solicitudes concurrentes y repetidas; no se simuló un corte físico de red durante el commit desde el navegador.
- La versión exacta de Motion del runtime recuperado sigue sin identificarse. El runtime original permanece intacto; su sustitución no forma parte de esta etapa.

Las reservas locales antiguas de la demo no se borraron ni se importaron automáticamente. La migración de compromisos reales requiere revisarlos y cargarlos desde el panel. El formulario de contacto continúa fuera del backend de reservas.
