import { PDFDocument, StandardFonts, rgb, PDFName, PDFString } from "pdf-lib";
import { CLUB_LOGO } from "../config/branding.js";
import {
  CLUB_TIME_ZONE,
  readableReservationDate,
} from "./reservationAccess.js";

export async function createReservationPdf(
  reservation,
  club,
  privateUrl,
  issuedAt = new Date(),
) {
  const document = await PDFDocument.create();
  document.setTitle(`Comprobante ${reservation.code} - ${club.name}`);
  document.setAuthor(club.name);
  document.setCreationDate(issuedAt);
  const page = document.addPage([595.28, 841.89]);
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(8 / 255, 17 / 255, 33 / 255),
    turquoise = rgb(43 / 255, 195 / 255, 176 / 255);
  const muted = rgb(0.32, 0.4, 0.52),
    pale = rgb(0.94, 0.97, 0.98);
  const text = (
    value,
    x,
    y,
    size = 12,
    font = regular,
    color = navy,
    width = 499,
  ) =>
    page.drawText(String(value), {
      x,
      y,
      size,
      font,
      color,
      maxWidth: width,
      lineHeight: size * 1.4,
    });
  page.drawRectangle({ x: 0, y: 690, width: 596, height: 152, color: navy });
  const logo = await document.embedJpg(CLUB_LOGO);
  page.drawImage(logo, { x: 48, y: 750, width: 52, height: 52 });
  text(club.name, 116, 778, 22, bold, rgb(1, 1, 1));
  text("COMPROBANTE DE RESERVA", 116, 754, 10, regular, turquoise);
  text(club.address, 48, 725, 10, regular, rgb(0.8, 0.85, 0.92));
  text(club.city, 48, 709, 10, regular, rgb(0.8, 0.85, 0.92));
  text("Referencia", 48, 654, 10, regular, muted);
  text(reservation.code, 48, 627, 23, bold);
  text(
    "Usá este código para comunicarte con el club.",
    48,
    607,
    10,
    regular,
    muted,
  );
  const states = {
    confirmed: "Confirmada",
    cancelled: "Cancelada",
    pending: "Pendiente",
    rejected: "Rechazada",
  };
  const money = (minor) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: reservation.currency || "ARS",
      minimumFractionDigits: minor % 100 ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(minor / 100);
  const totalMinor = reservation.totalMinor ?? reservation.total * 100;
  const paidMinor = reservation.paidMinor || 0;
  const balanceMinor =
    reservation.balanceMinor ?? Math.max(totalMinor - paidMinor, 0);
  const excessMinor = reservation.excessMinor || 0;
  const paymentStates = {
    pending: "Pendiente en el club",
    partial: "Pago parcial registrado",
    paid: "Pagado",
  };
  const rows = [
    ["Fecha", readableReservationDate(reservation)],
    ["Cancha", reservation.court],
    ["Horario", reservation.time],
    ["Duración", `${reservation.duration} minutos`],
    ["Importe acordado", money(totalMinor)],
    ["Pagado", money(paidMinor)],
    ["Saldo pendiente", money(balanceMinor)],
    ...(excessMinor ? [["Excedente", money(excessMinor)]] : []),
    ["Estado del pago", paymentStates[reservation.paymentStatus || "pending"]],
    ["Estado de la reserva", states[reservation.status] || reservation.status],
  ];
  rows.forEach(([label, value], index) => {
    const y = 570 - index * 36;
    page.drawLine({
      start: { x: 48, y: y - 16 },
      end: { x: 547, y: y - 16 },
      thickness: 0.5,
      color: rgb(0.83, 0.87, 0.92),
    });
    text(label, 48, y, 10, regular, muted);
    text(value, 190, y, 11, bold, navy, 350);
  });
  page.drawRectangle({ x: 48, y: 201, width: 499, height: 58, color: pale });
  text(
    paymentStates[reservation.paymentStatus || "pending"],
    64,
    235,
    13,
    bold,
  );
  text(
    "Este documento no es un comprobante fiscal",
    64,
    215,
    11,
    regular,
    muted,
  );
  text("Acceso privado a tu reserva", 48, 178, 14, bold);
  text(
    "El estado actualizado se consulta mediante el enlace.",
    48,
    159,
    11,
    regular,
    muted,
  );
  page.drawRectangle({
    x: 48,
    y: 103,
    width: 499,
    height: 38,
    color: turquoise,
  });
  text("Consultar el estado actualizado de mi reserva", 66, 117, 12, bold);
  const annotation = document.context.register(
    document.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [48, 103, 547, 141],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(privateUrl) },
    }),
  );
  page.node.set(PDFName.of("Annots"), document.context.obj([annotation]));
  text("No compartas este enlace con otras personas.", 48, 86, 10, bold, muted);
  const issued = new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: CLUB_TIME_ZONE,
  }).format(issuedAt);
  text(`Emitido: ${issued} (hora de Buenos Aires)`, 48, 48, 9, regular, muted);
  text(
    "Los pagos y el saldo corresponden al estado registrado al emitirlo.",
    48,
    32,
    9,
    regular,
    muted,
  );
  return document.save();
}
