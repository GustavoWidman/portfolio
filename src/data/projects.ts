import { both } from "./types";
import type { Localized, Text } from "./types";

export interface ProjectLink {
  label: Text;
  href: string;
}

/** One project of the work section: a panel of the stage, in order. */
export interface Project {
  /** Also the name of its art (`src/scripts/art/<id>.ts`, `src/components/art/<Id>.astro`). */
  id: string;
  /** What it is, in one sentence. Rich text (`components/home/Rich.astro`), as is `more`. */
  line: Localized;
  /** What makes it worth reading about, in a sentence or two. */
  more: Localized;
  links: ProjectLink[];
  /** Blog post about it, linked when released. */
  post?: string;
  /** What to know before reading the post. */
  postNote?: Localized;
}

const repo = (name: string): string => `https://github.com/GustavoWidman/${name}`;
const source = both("source", "código");

export const PROJECTS: Project[] = [
  {
    id: "upstreamer",
    line: both("a really fast reverse proxy in rust.", "um proxy reverso muito rápido, em rust."),
    more: both(
      "ahead of nginx, haproxy, envoy, caddy, and *pretty much everyone else*. handles updates without dropping a single connection, and *it served you this page*.",
      "na frente do nginx, do haproxy, do envoy, do caddy e de *praticamente todo mundo*. ele se atualiza sem derrubar uma única conexão, e *serviu esta página pra você*.",
    ),
    links: [{ label: source, href: repo("upstreamer") }],
    post: "upstreamer",
    postNote: both("about the old toy version", "sobre a versão antiga, de brinquedo"),
  },
  {
    id: "epitaph",
    line: both(
      "a kernel in rust that runs linux programs *faster than linux itself*.",
      "um kernel em rust que roda programas de linux *mais rápido que o próprio linux*.",
    ),
    more: both(
      "it boots nixos and runs containers, nginx and sshd from the same packages as linux. *the machine serving you this page* runs it, and you didn't even notice, did you?",
      "ele inicia o nixos e roda containers, nginx e sshd com os mesmos pacotes do linux. *a máquina que serve esta página* roda nele, e você nem percebeu, né?",
    ),
    links: [{ label: source, href: repo("epitaph-os") }],
  },
  {
    id: "surtr",
    line: both("a bootloader that's nice to look at.", "um bootloader bonito de se ver."),
    more: both(
      "it's the first thing my desktop runs, and the fire on the sword is the countdown. it adds *5.8 ms* to a boot. grub adds 87.7.",
      "é a primeira coisa que o meu desktop roda, e o fogo na espada é a contagem regressiva. ele soma *5,8 ms* a uma inicialização. o grub soma 87,7.",
    ),
    links: [
      { label: source, href: repo("surtr") },
      { label: "crate", href: "https://crates.io/crates/surtr" },
    ],
  },
  {
    id: "bifrost",
    line: both(
      "one command makes a local port public. for a while.",
      "um comando deixa uma porta local pública. por um tempo.",
    ),
    more: both(
      "it does the job of a cloudflare tunnel with parts i already run: my tailnet, my domain and upstreamer. every bridge *closes itself* within two days.",
      "faz o trabalho de um túnel da cloudflare com peças que eu já rodo: minha tailnet, meu domínio e o upstreamer. cada ponte *se fecha sozinha* em até dois dias.",
    ),
    links: [{ label: source, href: repo("bifrost") }],
  },
  {
    id: "coeus",
    line: both("deployment for a fleet of machines.", "deploy para uma frota de máquinas."),
    more: both(
      "i give the order and each machine deploys itself: one canary first, then the rest. a machine that loses its network *rolls itself back*.",
      "eu dou a ordem e cada máquina faz o próprio deploy: primeiro uma canária, depois o resto. a máquina que perde a rede *volta sozinha* pra versão anterior.",
    ),
    links: [{ label: source, href: repo("coeus") }],
  },
  {
    id: "phoebe",
    line: both("monitoring with no central server.", "monitoramento sem servidor central."),
    more: both(
      "every node keeps a full copy of the metrics, logs and alerts, so *any of them can die* and the rest still page me.",
      "cada nó guarda uma cópia completa das métricas, logs e alertas. *qualquer um pode morrer* e os outros ainda me avisam.",
    ),
    links: [{ label: source, href: repo("phoebe") }],
  },
  {
    id: "norn",
    line: both(
      "dns that lives next to the service that needs it.",
      "dns que mora ao lado do serviço que precisa dele.",
    ),
    more: both(
      "there is no state file: each record says who owns it. remove a service and *its records leave with it*.",
      "não existe arquivo de estado: cada registro diz quem é o dono. remova um serviço e *os registros dele vão junto*.",
    ),
    links: [{ label: source, href: repo("norn") }],
  },
  {
    id: "shimeji",
    line: both(
      "korea's standard hash functions, in pure rust.",
      "as funções de hash padrão da coreia, em rust puro.",
    ),
    more: both(
      "lsh-256 and lsh-512, measured against *nine other implementations* on five cpus. a published crate and a paper, with joão victor wandermurem.",
      "lsh-256 e lsh-512, medidas contra *outras nove implementações* em cinco cpus. um crate publicado e um artigo, com joão victor wandermurem.",
    ),
    links: [
      { label: both("the paper", "o artigo"), href: "#paper-shimeji" },
      { label: source, href: repo("shimeji") },
      { label: "crate", href: "https://crates.io/crates/shimeji" },
    ],
  },
  {
    id: "caissa",
    line: both(
      "a chess site that runs entirely on your device.",
      "um site de xadrez que roda inteiro no seu aparelho.",
    ),
    more: both(
      "game review, a coach, puzzles and 49 bots, all of it *offline in the browser*.",
      "análise de partidas, um treinador, problemas e 49 bots, tudo *offline no navegador*.",
    ),
    links: [
      { label: both("play", "jogar"), href: "https://caissa.r3dlust.com" },
      { label: source, href: repo("caissa") },
    ],
  },
];
