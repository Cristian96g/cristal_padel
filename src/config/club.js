import { Sparkles } from "../vendor/runtime.js";
import CLUB from "./club-details.json" with { type: "json" };
const OPENING_MINUTES = 480;
const CLOSING_MINUTES = 1380;
const TURN_DURATION = 90;
const COURTS = [
  {
    id: 1,
    name: "Cancha 1",
    type: "Cancha cerrada y techada",
    icon: Sparkles,
    price: 32e3,
  },
  {
    id: 2,
    name: "Cancha 2",
    type: "Cancha cerrada y techada",
    icon: Sparkles,
    price: 36e3,
  },
];
const OPENING_HOURS = [
  {
    d: "Lunes a Viernes",
    h: "08:00 \u2013 23:00",
  },
  {
    d: "S\xE1bados",
    h: "08:00 \u2013 23:00",
  },
  {
    d: "Domingos y feriados",
    h: "09:00 \u2013 22:00 *",
  },
];
export {
  CLUB,
  OPENING_MINUTES,
  CLOSING_MINUTES,
  TURN_DURATION,
  COURTS,
  OPENING_HOURS,
};
