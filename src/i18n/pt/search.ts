import type { search as en } from "../en/search";
import type { Widen } from "../types";

export const search: Widen<typeof en> = {
  search: {
    label: "buscar nos textos",
    placeholder: (count: number): string =>
      count === 1 ? "buscar em 1 texto" : `buscar em ${count} textos`,
    results: "textos",
    newest: "mais recentes",
    found: (count: number): string => (count === 1 ? "1 texto" : `${count} textos`),
    nothing: "nenhum texto fala disso.",
    closest: "nenhum texto fala disso. os mais próximos:",
    failed: "os textos não carregaram. tente de novo.",
    close: "fechar",
  },
};
