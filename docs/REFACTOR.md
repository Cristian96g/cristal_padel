> Informe histórico de la refactorización inicial. La persistencia local y el panel demo descritos aquí fueron reemplazados por el backend real. Consultá [README](../README.md) y [validación del backend](../BACKEND-VALIDATION.md) para el estado actual.

# Refactor conservador

## Organización

- `src/App.jsx`: coordinación de pantallas, apertura de reservas y devolución del foco.
- `src/components/sections/`: portada, navegación, instalaciones/galería, agenda, ubicación, contacto y pie.
- `src/components/booking/`: selector de cancha y horarios, formulario, pie del modal, conflictos y confirmación.
- `src/components/reservations/`: consulta, resultado, resumen y estado.
- `src/components/club/`: panel de la demo.
- `src/components/Modal.jsx`, `Lightbox.jsx`, `DaySelector.jsx`, `AvailabilityGrid.jsx` y `ui.jsx`: elementos compartidos y decoraciones animadas.
- `src/config/`: datos personalizados del club, precios, horarios, calendario, imágenes y logo original.
- `src/lib/availability.js`: fechas locales, claves de turnos y disponibilidad.
- `src/lib/reservations.js`: lectura, escritura, creación, normalización de códigos y cambio de estado.
- `src/hooks/useReservations.js`: sincronización con almacenamiento, foco, visibilidad y consulta cada 1.500 ms.
- `src/hooks/useTimeouts.js`: temporizadores de eventos con cancelación al desmontar su propietario.
- `src/lib/animation.js`, `dom.jsx`, `modalSession.js`: variantes originales, geometría y coordinación del scroll/foco entre salidas animadas.

No se agregaron contenedores DOM al separar componentes. Se conservaron textos, clases, atributos, claves, `layoutId`, variantes y tiempos. El CSS y el runtime se conservan byte por byte. La prueba de contrato compara valores literales de clases, claves, estilos y propiedades Motion contra el JSX anterior; no reemplaza una comparación de píxeles o animaciones.

Se eliminaron las variantes desconectadas `bi`, `Va` y el alias sin uso `pp_ez`. Se renombraron los componentes y las dependencias abreviadas, los estados principales de reservas y consulta, y los parámetros de las reglas de negocio. Quedan algunos nombres locales cortos en geometría y decoraciones; no se les asignaron significados especulativos.

## Compatibilidad de datos

Se conserva `ppc_demo_reqs_v1`, el formato del registro, los códigos `CRP-` y la consulta compatible con `PPC-`. Las fechas siguen siendo claves locales sin ceros de relleno, no UTC. Reservas pendientes y confirmadas ocupan turnos; rechazadas los liberan. Se conserva el respaldo en memoria cuando falla el almacenamiento.

No se modificaron las peculiaridades de la demo: ocupación sintética, calendario de siete días calculado al montar, confirmación automática, horario de agenda de 08:00 a 23:00 y texto especial de domingos. También siguen los textos de transporte y los enlaces de contacto originales, aunque algunos no coinciden con la dirección personalizada. Cambiarlos sería una modificación de contenido/comportamiento fuera de este refactor.

## Runtime recuperado

`src/vendor/runtime.js` ofrece nombres públicos descriptivos sin modificar las bibliotecas:

| Exportación recuperada | API identificada |
| --- | --- |
| `d`, `rC` | Envoltorios de la misma instancia React; `d.default` es React 18.3.1 |
| `oC` | ReactDOM, incluyendo `createRoot`; el bundle declara `18.3.1-next-f1338f8080-20240426` |
| `O`, `Et`, `ra` | `motion`, `AnimatePresence`, `MotionConfigContext` |
| `mr`, `Nm` | `useMotionValue`, `useMotionTemplate` |
| `Kf`, `Om`, `Yf` | `useScroll`, `useSpring`, `useTransform` |
| `Bi`, `Ai`, `kn`, `hr`, `gr`, `to`, `wn`, `Ba`, `ki`, `xr`, `yi`, `Vi`, `wi`, `Mi`, `vi`, `ao`, `Si`, `Pi`, `Ci`, `Di`, `Fi`, `Ii` | Iconos Lucide, mapeados individualmente en `runtime.js` |

La licencia identifica Lucide React 0.468.0. No se pudo recuperar con certeza la versión exacta de Motion ni acreditar equivalencia del ReactDOM compilado con una distribución npm concreta. Se conserva por eso **todo el runtime**, con sus licencias. Sustituir sólo React o Lucide introduciría otra instancia de React mientras Motion sigue ligado al runtime original. No se instalaron dependencias de ejecución adicionales.

Para completar la migración se necesitan el lockfile/fuente original o una versión candidata de Motion validada junto con ReactDOM, iconos y configuración de Motion. Debe comprobarse especialmente presencia/salida, geometría compartida, reducción de movimiento y scroll antes de cambiar imports. No se editaron internamente las bibliotecas.

## Comprobaciones

- Compilaciones incrementales de producción con Vite.
- Ocho pruebas con `npm test`: seis de reservas y dos de preservación de CSS/runtime/valores visuales.
- Comparación manual de portada, selector y formulario en escritorio (1440 × 900) y viewport móvil (390 × 844), usando una copia ejecutable del código anterior.
- Creación y consulta de reservas de prueba, incluidos datos persistidos antes del refactor; consulta exitosa después de recargar.
- Apertura de galería, cierre por Escape y botón, y recuperación de `body.style.overflow` al terminar la salida.
- Reserva y consulta completas en viewport móvil, cambio de cancha y apertura del panel mostrando las reservas persistidas. Galería móvil comparada con la original. Sin errores de consola en la última navegación verificada.

Los datos de prueba sólo corresponden a la demo local en los puertos de verificación. No se enviaron mensajes ni se hicieron cobros.

## Límites de la verificación

La inspección visual es manual, no una prueba de igualdad píxel por píxel ni cuadro a cuadro. No se verificaron todos los anchos intermedios, un dispositivo móvil físico con teclado virtual, todos los navegadores, ni todas las combinaciones de reducción de movimiento. Las fotos externas siguen dependiendo de sus direcciones originales. El fallback antiguo de copia al portapapeles y los recorridos de contacto externos no fueron verificados en navegador. No se afirma equivalencia exhaustiva fuera de los recorridos comprobados.
