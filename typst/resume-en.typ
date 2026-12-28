#set document(title: "Gustavo Widman, resume", author: "Gustavo Widman")
#set page(margin: (left: 0.5in, right: 0.5in, top: 0.5in, bottom: 0.5in), paper: "a4")
#set text(font: "Times New Roman", size: 10pt, lang: "en")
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
    São Paulo, Brazil #h(0.25em) | #h(0.25em) #link("mailto:gustavowidman\@gmail.com")[gustavowidman\@gmail.com] #h(0.25em) | #h(0.25em) #link("https://linkedin.com/in/gustavo-widman")[linkedin.com/in/gustavo-widman] #h(0.25em) | #h(0.25em) #link("https://github.com/GustavoWidman")[github.com/GustavoWidman] #h(0.25em) | #h(0.25em) #link("https://guswid.com")[guswid.com]
  ]
]
#v(6pt)

#section("Professional Experience")

*Azion* #h(1fr) São Paulo, SP \
_Software Engineer II_ #h(1fr) Apr 2026 – Present
- Led the design of *Durable Objects* for the edge JavaScript runtime, in *Rust*. Compatible with Cloudflare's, so existing Durable Objects code runs on it.
- Took it from first release to an experimental launch on *every production edge in less than 15 days*.
- Designed the same runtime's *hot restart* and request handover.

#gap
*CamelSec* #h(1fr) Remote \
_Technical Lead, Security Infrastructure_ #h(1fr) Apr 2025 – Dec 2025
- Owned the infrastructure, internal tooling and operations of a cybersecurity consultancy startup.
- Built reproducible *NixOS* environments across *10+ machines*, and *WireGuard* networks with isolated staging for clients.
- Ran penetration tests and red-team engagements for enterprise clients.

#gap
*MW APP IT Consulting* #h(1fr) São Paulo, SP \
_Software Engineer_ #h(1fr) Jan 2021 – Apr 2025
- Led teams that delivered software for *CESP*, *Hunter Douglas* and *CETESB*, across backend, frontend and database layers.
- Made database queries *up to 2.43x* faster across *MS SQL*, *MySQL* and *SQLite*.

#v(6pt)

#section("Selected Projects")

*upstreamer*, a reverse proxy and static file server in Rust #h(1fr) #repo("upstreamer")
- Speaks HTTP/1.1, HTTP/2 and HTTP/3, issues its own certificates, balances load with health checks and rate limits, discovers services in Kubernetes, and upgrades itself without dropping a connection.
- First in all nine throughput and memory tests against nginx, HAProxy, Envoy, Caddy and six other servers. On two cores it answers *664,121 HTTP/2 requests per second*, 71% more than the next one.

#gap
*epitaph*, a kernel in Rust that runs Linux programs #h(1fr) #repo("epitaph-os")
- Runs unmodified Linux binaries, containers and NixOS on x86-64 and ARM64. One of my servers runs on it.
- Boots NixOS to a running nginx in *156 ms, against 483 ms for Linux* on the same VM, and nginx proxies 62% more requests per second on it. Ahead of Linux in 351 of 667 measurements, behind in 211.

#gap
*surtr*, a UEFI bootloader in Rust #h(1fr) #link("https://crates.io/crates/surtr")[Crate] · #repo("surtr")
- Starts Linux, Windows and macOS, and reads the same configuration as systemd-boot. Adds *5.8 ms* to a boot, against 13.0 for systemd-boot and 87.7 for GRUB.

#gap
*coeus, phoebe and norn*, the tools that run my six NixOS and macOS machines #h(1fr) #repo("coeus", label: "coeus") · #repo("phoebe", label: "phoebe") · #repo("norn", label: "norn")
- *coeus* deploys: every machine updates itself, a canary first, and rolls back when it loses its network.
- *phoebe* monitors with no central server: every node keeps all metrics, logs and alerts, so any one can go down.
- *norn* keeps Cloudflare DNS next to the services that need it, with no state file.

#v(6pt)

#section("Research")

*Does the Language Matter to a Coding Agent?* #h(1fr) #link("https://doi.org/10.2139/ssrn.7695922")[SSRN], Nov 2026
- Nine models wrote 5,888 programs in eight languages. *Rust came first for every model.* With Laíza Ribeiro da Silva.

#gap
*Volund: An Empirical Study of Unattended Multiagent Program Optimization.* #h(1fr) #link("https://doi.org/10.2139/ssrn.7610439")[SSRN], Oct 2026
- Agents left alone made one C++ program *2.24, 4.55 and 5.45 times faster* in three runs. With Laíza Ribeiro da Silva.

#gap
*Fast LSH-256 and LSH-512 in Pure Rust on Arm and x86.* #h(1fr) #link("https://github.com/GustavoWidman/shimeji/blob/main/fast_lsh_256_and_lsh_512_in_pure_rust_on_arm_and_x86.pdf")[Paper] · #link("https://crates.io/crates/shimeji")[Crate], 2026
- Korea's hash standard at *3 GB/s* on one Apple M6 core, almost twice the best of nine others. With João Victor Wandermurem.

#gap
*FerriSync.* Rsync-style file synchronization in Rust. Research in progress, no public code yet. #h(1fr) #link("https://guswid.com/blog/modernizing-rsync")[Blog post]

#v(6pt)

#section("Technical Skills")
- *Languages*: Rust, Go, C/C++, Python, TypeScript, C\#/.NET, Assembly (x86-64, ARM64), SQL.
- *Rust*: Tokio, Actix, Axum, Rayon, `no_std`, SIMD, memory-mapped I/O, concurrency, low-latency services.
- *Systems & Networking*: Linux, kernel development, TCP/IP, HTTP/2, HTTP/3, TLS, WireGuard, profiling, benchmarking.
- *Infrastructure*: Nix/NixOS, Kubernetes, Docker, Prometheus, GitHub Actions.
- *Security*: Network Penetration Testing, Red Teaming, ISO 27001 Compliance, Reverse Engineering.

#v(6pt)

#section("Education")
*Inteli (Institute of Technology and Leadership)* #h(1fr) São Paulo, SP \
_Bachelor of Computer Engineering_ #h(1fr) Graduated in 2026
- Was president of EchoSec, the college's cybersecurity league. Ran CTFs and workshops on offensive security.
