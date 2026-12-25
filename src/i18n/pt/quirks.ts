import type { quirks as en } from "../en/quirks";
import type { Widen } from "../types";

export const quirks: Widen<typeof en> = {
  notFound: {
    title: "página não encontrada",
    heading: "aqui não corre nada.",
    message: "a página mudou de lugar, ou nunca existiu.",
    path: "você pediu",
    nearest: "talvez você queira",
    home: "início",
    blog: "textos",
  },
};
