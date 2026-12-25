import { both } from "./types";
import type { Localized } from "./types";

/** A service of the figure and the dns records that belong to it. */
export interface Service {
  id: string;
  records: string[];
}

export const SERVICES: Service[] = [
  { id: "portfolio", records: ["guswid.com", "r3dlust.com"] },
  { id: "blog", records: ["blog.guswid.com"] },
  { id: "caissa", records: ["caissa.r3dlust.com"] },
];

const one = (service: Service): boolean => service.records.length === 1;

/** The line under the tree. */
export const NORN_LINES = {
  rest: both("three services, four records.", "três serviços, quatro registros."),
  gone: (service: Service): Localized =>
    both(
      `${service.id} is gone. so ${one(service) ? "is its record" : "are its records"}.`,
      `${service.id} saiu. ${one(service) ? "o registro dele foi" : "os registros dele foram"} junto.`,
    ),
  back: (service: Service): Localized =>
    both(
      `${service.id} is back. so ${one(service) ? "is its record" : "are its records"}.`,
      `${service.id} voltou. ${one(service) ? "o registro dele também" : "os registros dele também"}.`,
    ),
};
