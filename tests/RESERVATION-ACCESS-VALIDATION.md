# Confirmación y consulta: acceso privado y comprobante

Validación del 23 de noviembre de 2026, con MongoDB temporal y datos ficticios. No se modificaron reservas de Atlas.

- `node --test tests/reservation-access.test.js tests/preservation.test.js`: 6 pruebas aprobadas. Cubren fechas del club, copia correcta/fallida, compartir con lista explícita de campos, PDF real con logo y enlace clicable y preservación del CSS/runtime/contrato visual fuera de los cambios autorizados.
- `npm run build -- --configLoader native`: compilación correcta. La biblioteca PDF se carga al solicitar el comprobante.
- Navegador integrado: reserva pública, confirmación, copia del enlace completo y del código, recuperación del resumen después de recargar el enlace privado y consulta sin formulario protagonista.
- Revisión visual en escritorio y viewport de 390 × 844, sin desborde horizontal en la consulta y sus acciones.
- PDF generado con el módulo entregado: revisión visual de la página renderizada y extracción de texto; datos del turno, identidad del club, avisos de pago, estado y enlace correctos; sin nombre ni teléfono.

Límites: el navegador integrado mostró la generación correcta del PDF, pero no entregó el evento de descarga; queda comprobar el archivo descargado desde un navegador habitual. La alternativa ante rechazo del portapapeles y los resultados del menú nativo de compartir se comprobaron mediante pruebas con APIs simuladas; falta verificarlos en un teléfono físico. No se realizó una comparación de animaciones cuadro a cuadro.
