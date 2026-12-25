import { SERVICES } from "../../../data/norn";
import type { Labels } from "./tree";

/** Width of one letter of a button and of a record, in CSS pixels, as `norn.css` sets them. */
const BUTTON = { wide: 9.4, tall: 8.6 };
const RECORD = { wide: 8.4, tall: 7.2 };

/** How much room the words need on a picture whose characters are `cw` CSS pixels wide. */
export function labelsFor(cw: number, wide: boolean): Labels {
  const size = wide ? "wide" : "tall";
  return {
    buttons: SERVICES.map(({ id }) => (id.length * BUTTON[size]) / cw + 2),
    records: SERVICES.map(({ records }) =>
      records.map((name) => (name.length * RECORD[size]) / cw + 1),
    ),
  };
}
