import { both } from "./types";
import type { Localized, Text } from "./types";

/** One stop of the career path, oldest first. */
export interface Stop {
  id: string;
  /** Joins the main course from the side (study, volunteering). */
  tributary?: true;
  place: Text;
  role: Localized;
  when: Localized;
  body: Localized[];
}

export const CAREER: Stop[] = [
  {
    id: "mwapp",
    place: "mw app it consulting",
    role: both("software engineer", "engenheiro de software"),
    when: both("2021 to 2025", "2021 a 2025"),
    body: [
      both(
        "led teams that delivered software for cesp, hunter douglas and cetesb.",
        "liderei equipes que entregaram software para cesp, hunter douglas e cetesb.",
      ),
    ],
  },
  {
    id: "inteli",
    tributary: true,
    place: "inteli",
    role: both("computer engineering", "engenharia da computação"),
    when: both("graduated in 2026", "formado em 2026"),
    body: [
      both(
        "president of echosec, the college's cybersecurity league. ran ctfs and workshops, and taught linux, binary exploitation and offensive security.",
        "presidente da echosec, a liga de cibersegurança da faculdade. organizei ctfs e workshops, e ensinei linux, exploração de binários e segurança ofensiva.",
      ),
    ],
  },
  {
    id: "camelsec",
    place: "camelsec",
    role: both(
      "technical lead, security infrastructure",
      "líder técnico, infraestrutura de segurança",
    ),
    when: both("april to december 2025", "abril a dezembro de 2025"),
    body: [
      both(
        "owned the infrastructure, tooling and operations of a security consultancy, and broke into companies that had asked us to.",
        "cuidei da infraestrutura, das ferramentas e das operações de uma consultoria de segurança, e invadi empresas que tinham pedido isso.",
      ),
    ],
  },
  {
    id: "azion",
    place: "azion",
    role: both("software engineer ii", "engenheiro de software ii"),
    when: both("since april 2026", "desde abril de 2026"),
    body: [
      both(
        "i led the design of durable objects for the edge javascript runtime. it went from first release to an experimental launch on every production edge in 15 days, with a compatible api, so existing durable objects code runs on it.",
        "liderei o design dos durable objects do runtime javascript de edge. foram 15 dias da primeira versão até um lançamento experimental em todos os edges de produção, com uma api compatível, então código de durable objects que já existe roda nele.",
      ),
      both(
        "i also designed the runtime's hot restart. a release that can't start falls back to the last good one by itself, on every production host.",
        "também projetei o hot restart do runtime. uma versão que não consegue iniciar volta sozinha pra última que funcionava, em todos os hosts de produção.",
      ),
    ],
  },
];
