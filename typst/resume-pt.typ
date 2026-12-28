#set document(title: "Gustavo Widman, currículo", author: "Gustavo Widman")
#set page(margin: (left: 0.5in, right: 0.5in, top: 0.5in, bottom: 0.5in), paper: "a4")
#set text(font: "Times New Roman", size: 10pt, lang: "pt")
#set par(leading: 0.5em, spacing: 0.5em)

#let section(title) = {
  v(12pt, weak: true)
  {
    set text(size: 12pt, weight: "bold")
    upper(title)
  }
  line(length: 100%, stroke: 0.4pt)
}

#let gap = v(8pt, weak: true)

#let repo(name, label: "GitHub") = link("https://github.com/GustavoWidman/" + name)[#label]

#align(center)[
  #text(size: 24.88pt, weight: "bold")[Gustavo Widman]
  #v(-2pt)
  #text(size: 9pt)[
    São Paulo, Brasil #h(0.25em) | #h(0.25em) #link("mailto:gustavowidman\@gmail.com")[gustavowidman\@gmail.com] #h(0.25em) | #h(0.25em) #link("https://linkedin.com/in/gustavo-widman")[linkedin.com/in/gustavo-widman] #h(0.25em) | #h(0.25em) #link("https://github.com/GustavoWidman")[github.com/GustavoWidman] #h(0.25em) | #h(0.25em) #link("https://guswid.com")[guswid.com]
  ]
]
#v(6pt)

#section("Experiência Profissional")

*Azion* #h(1fr) São Paulo, SP \
_Engenheiro de Software II_ #h(1fr) Abr 2026 – Presente
- Liderei o design dos *Durable Objects* do runtime JavaScript de edge, em *Rust*. Compatíveis com os da Cloudflare, então código de Durable Objects que já existe roda neles.
- Levei o projeto da primeira versão a um lançamento experimental em *todos os edges de produção em menos de 15 dias*.
- Projetei o *hot restart* e a passagem de requisições desse mesmo runtime.

#gap
*CamelSec* #h(1fr) Remoto \
_Líder Técnico, Infraestrutura de Segurança_ #h(1fr) Abr 2025 – Dez 2025
- Cuidei da infraestrutura, das ferramentas internas e das operações de uma startup de consultoria em cibersegurança.
- Construí ambientes *NixOS* reprodutíveis em *10+ máquinas*, e redes *WireGuard* com staging isolado para os clientes.
- Executei testes de intrusão e operações de red team para clientes corporativos.

#gap
*MW APP IT Consulting* #h(1fr) São Paulo, SP \
_Engenheiro de Software_ #h(1fr) Jan 2021 – Abr 2025
- Liderei equipes que entregaram software para *CESP*, *Hunter Douglas* e *CETESB*, em backend, frontend e banco de dados.
- Deixei consultas a bancos de dados *até 2,43x* mais rápidas em *MS SQL*, *MySQL* e *SQLite*.

#v(6pt)

#section("Projetos Selecionados")

*upstreamer*, um proxy reverso e servidor de arquivos estáticos em Rust #h(1fr) #repo("upstreamer")
- Fala HTTP/1.1, HTTP/2 e HTTP/3, emite os próprios certificados, distribui carga com health checks e limites de requisições, descobre serviços no Kubernetes e se atualiza sem derrubar nenhuma conexão.
- Primeiro em todos os nove testes de vazão e memória contra nginx, HAProxy, Envoy, Caddy e outros seis servidores. Em dois núcleos, responde *664.121 requisições HTTP/2 por segundo*, 71% a mais que o segundo colocado.

#gap
*epitaph*, um kernel em Rust que roda programas de Linux #h(1fr) #repo("epitaph-os")
- Roda binários de Linux sem modificação, containers e NixOS em x86-64 e ARM64. Um dos meus servidores roda nele.
- Inicia o NixOS até o nginx estar no ar em *156 ms, contra 483 ms do Linux* na mesma VM, e nele o nginx repassa 62% mais requisições por segundo. À frente do Linux em 351 de 667 medições, atrás em 211.

#gap
*surtr*, um bootloader UEFI em Rust #h(1fr) #link("https://crates.io/crates/surtr")[Crate] · #repo("surtr")
- Inicia Linux, Windows e macOS, e lê a mesma configuração do systemd-boot. Soma *5,8 ms* à inicialização, contra 13,0 do systemd-boot e 87,7 do GRUB.

#gap
*coeus, phoebe e norn*, as ferramentas que cuidam das minhas seis máquinas NixOS e macOS #h(1fr) #repo("coeus", label: "coeus") · #repo("phoebe", label: "phoebe") · #repo("norn", label: "norn")
- *coeus* faz o deploy: cada máquina se atualiza sozinha, primeiro uma canária, e volta à versão anterior se perde a rede.
- *phoebe* monitora sem servidor central: cada nó guarda todas as métricas, logs e alertas, então qualquer um pode cair.
- *norn* mantém o DNS da Cloudflare ao lado dos serviços que precisam dele, sem arquivo de estado.

#v(6pt)

#section("Pesquisa")

*Does the Language Matter to a Coding Agent?* #h(1fr) #link("https://doi.org/10.2139/ssrn.7695922")[SSRN], nov 2026
- Nove modelos escreveram 5.888 programas em oito linguagens. *Rust foi o melhor em todos.* Com Laíza Ribeiro da Silva.

#gap
*Volund: An Empirical Study of Unattended Multiagent Program Optimization.* #h(1fr) #link("https://doi.org/10.2139/ssrn.7610439")[SSRN], out 2026
- Agentes sozinhos deixaram um programa em C++ *2,24, 4,55 e 5,45 vezes mais rápido*. Com Laíza Ribeiro da Silva.

#gap
*Fast LSH-256 and LSH-512 in Pure Rust on Arm and x86.* #h(1fr) #link("https://github.com/GustavoWidman/shimeji/blob/main/fast_lsh_256_and_lsh_512_in_pure_rust_on_arm_and_x86.pdf")[Artigo] · #link("https://crates.io/crates/shimeji")[Crate], 2026
- O hash padrão da Coreia a *3 GB/s* em um núcleo do Apple M6, quase o dobro do segundo. Com João Victor Wandermurem.

#gap
*FerriSync.* Sincronização de arquivos no estilo do rsync, em Rust. Pesquisa em andamento, ainda sem código público. #h(1fr) #link("https://guswid.com/blog/modernizing-rsync")[Post]

#v(6pt)

#section("Habilidades Técnicas")
- *Linguagens*: Rust, Go, C/C++, Python, TypeScript, C\#/.NET, Assembly (x86-64, ARM64), SQL.
- *Rust*: Tokio, Actix, Axum, Rayon, `no_std`, SIMD, I/O mapeado em memória, concorrência, serviços de baixa latência.
- *Sistemas & Redes*: Linux, desenvolvimento de kernel, TCP/IP, HTTP/2, HTTP/3, TLS, WireGuard, profiling, benchmarking.
- *Infraestrutura*: Nix/NixOS, Kubernetes, Docker, Prometheus, GitHub Actions.
- *Segurança*: Testes de Intrusão em Redes, Red Teaming, Conformidade ISO 27001, Engenharia Reversa.

#v(6pt)

#section("Educação")
*Inteli (Instituto de Tecnologia e Liderança)* #h(1fr) São Paulo, SP \
_Bacharelado em Engenharia da Computação_ #h(1fr) Formado em 2026
- Fui presidente da EchoSec, a liga de cibersegurança da faculdade. Organizei CTFs e workshops de segurança ofensiva.
