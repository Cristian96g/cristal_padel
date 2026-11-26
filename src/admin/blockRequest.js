export class BlockRequestError extends Error {
  constructor(message, status = 0, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Keep administrative diagnostics separate from the public booking client.
export async function requestBlock(path, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api" + path, {
      method: "POST",
      credentials: "same-origin",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...options.headers },
      body: JSON.stringify(options.body),
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new BlockRequestError(
        `El servidor devolvió una respuesta no válida (HTTP ${response.status}). No se pudo confirmar el bloqueo; actualizá la agenda antes de reintentar.`,
        response.status,
      );
    }
    if (!response.ok) {
      let message;
      if (response.status === 409) {
        const reservations = result?.details?.some((item) => item.code);
        message = reservations
          ? "La franja se superpone con una reserva vigente. Cambiá Desde, Hasta o la cancha."
          : "La franja se superpone con un bloqueo vigente. Elegí otra franja.";
      } else if (response.status === 400 || response.status === 422) {
        message = `Revisá los datos del bloqueo: ${result?.error || "Fecha, cancha u horario inválidos."}`;
      } else if (response.status === 401 || response.status === 403) {
        message =
          "La sesión no permite guardar el bloqueo. Volvé a iniciar sesión.";
      } else if (response.status === 429) {
        message =
          "Demasiadas solicitudes. Esperá unos segundos antes de volver a guardar.";
      } else {
        message = `El servidor no pudo confirmar el bloqueo (HTTP ${response.status}). Actualizá la agenda antes de reintentar.`;
      }
      throw new BlockRequestError(message, response.status, result?.details);
    }
    if (!result?._id || result.active !== true) {
      throw new BlockRequestError(
        "La respuesta del servidor no confirmó el bloqueo. Actualizá la agenda antes de reintentar.",
        response.status,
      );
    }
    return result;
  } catch (error) {
    if (error instanceof BlockRequestError) throw error;
    throw new BlockRequestError(
      controller.signal.aborted
        ? "El servidor tardó demasiado en responder. No se pudo confirmar el bloqueo; revisá la agenda antes de reintentar. Tus datos siguen en el formulario."
        : "Se perdió la conexión con el servidor. No se pudo confirmar el bloqueo; revisá la conexión y la agenda antes de reintentar. Tus datos siguen en el formulario.",
    );
  } finally {
    clearTimeout(timer);
  }
}
