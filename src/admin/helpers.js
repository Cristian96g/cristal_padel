export const minutes = (value) => {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
};
export const statusLabel = {
  free: "○ Libre",
  reserved: "● Reservado",
  blocked: "⊘ Bloqueado",
  past: "— Pasado",
};
