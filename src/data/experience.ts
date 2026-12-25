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
  /** Rich text (`components/home/Rich.astro`). */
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
        "led teams that delivered software for *cesp, hunter douglas and cetesb*.",
        "liderei equipes que entregaram software para *cesp, hunter douglas e cetesb*.",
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
        "*president of echosec*, the college's cybersecurity league. ran ctfs and workshops, and taught linux, binary exploitation and offensive security.",
        "*presidente da echosec*, a liga de cibersegurança da faculdade. organizei ctfs e workshops, e ensinei linux, exploração de binários e segurança ofensiva.",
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
        "owned the infrastructure, internal tooling and operations of a cybersecurity consultancy startup. also *broke into companies* that had asked us to.",
        "cuidei da infraestrutura, das ferramentas internas e das operações de uma startup de consultoria em cibersegurança. também *invadi empresas* que tinham pedido isso.",
      ),
    ],
  },
  {
    id: "azion",
    place: "azion",
    role: both("software engineer II", "engenheiro de software II"),
    when: both("since april 2026", "desde abril de 2026"),
    body: [
      both(
        "i led the design of durable objects for the rust edge javascript runtime. took it from first release to an experimental launch on *every production edge in less than 15 days*, with an api compatible with cloudflare's, so existing durable objects code runs on it.",
        "liderei o design dos durable objects do runtime javascript de edge, feito em rust. levei ele da primeira versão a um lançamento experimental em *todos os edges de produção em menos de 15 dias*, com uma api compatível com a da cloudflare, então código de durable objects que já existe roda nele.",
      ),
      both(
        "i also designed that same runtime's hot restart and request handover, amongst other things. [talk to me if you want to know more](#contact)",
        "também projetei o hot restart e a passagem de requisições desse mesmo runtime, entre outras coisas. [fale comigo se quiser saber mais](#contact)",
      ),
    ],
  },
];
