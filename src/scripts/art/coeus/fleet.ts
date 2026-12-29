import { FIRST_VERSION } from "../../../data/coeus";
import type { CoeusWords } from "../../../data/coeus-words";

/** What a machine is doing. `new` has taken the version and is still being watched; then it cools. */
type Doing = "idle" | "waiting" | "rising" | "new" | "cooling" | "lost" | "draining";
type Rollout = "rest" | "canary" | "breath" | "wave" | "done";

export interface Rack {
  net: boolean;
  doing: Doing;
  /** The version it runs and the one coming in, as far as `level` (0 to 1). */
  runs: number;
  takes: number;
  level: number;
  /** 1 while the version is new, 0 once it is the ordinary one. */
  heat: number;
  /** Seconds until it does the next thing: start, or roll back. */
  wait: number;
  /** Since the order left for it, in seconds; negative when none is on its way. */
  order: number;
}

/** Seconds a machine waits for its network before it goes back. */
const GUARD = 3;
const TRAVEL = 0.7;
/** Seconds a machine is watched after it took a version. */
const WATCH = 1.5;

/**
 * The rules of a rollout: the canary alone, a pause to see it healthy, then everyone else. A
 * machine that takes a version off the network goes back to the last one, a canary that goes
 * back stops the rollout, and a machine that comes back takes what it missed.
 */
export class Fleet {
  readonly racks: Rack[];
  /** The newest version that passed the canary. */
  private released = FIRST_VERSION;
  private version = FIRST_VERSION;
  private rollout: Rollout = "rest";
  private clock = 2.2;
  private cycle = 0;
  private played = false;
  /** No rollout starts by itself. */
  still = false;
  private accident = -1;
  private broken = 0;
  private repair = 0;

  constructor(
    count: number,
    private readonly words: CoeusWords,
    private readonly say: (line: () => string, aloud: boolean) => void,
    private readonly splash: (rack: number, force: number) => void,
  ) {
    this.racks = Array.from({ length: count }, () => ({
      net: true,
      doing: "idle",
      runs: FIRST_VERSION,
      takes: FIRST_VERSION,
      level: 0,
      heat: 0,
      wait: 0,
      order: -1,
    }));
    this.pass("rest", FIRST_VERSION, 0, false);
  }

  /** Says one of the sentences, filled in when it is told: the language may be another by then. */
  private pass(
    key: Exclude<keyof CoeusWords, "racks">,
    v: number,
    i: number,
    aloud: boolean,
    left = 0,
  ): void {
    this.say(() => {
      const values: Record<string, string | number> = { rack: this.words.racks[i] ?? "", v, left };
      return this.words[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
    }, aloud);
  }

  private tell(key: Exclude<keyof CoeusWords, "racks">, v = this.version, i = 0, left = 0): void {
    this.pass(key, v, i, this.played, left);
  }

  /** The visitor took over: nothing breaks by itself from here on. */
  private play(): void {
    this.played = true;
    if (this.accident >= 0) this.accident = -1;
  }

  deploy(byHand: boolean): void {
    if (byHand) this.play();
    if (this.rollout !== "rest" && this.rollout !== "done") {
      this.tell(this.rollout === "canary" && !this.racks[0]!.net ? "away" : "busy");
      return;
    }
    for (const rack of this.racks) if (rack.doing === "cooling") this.settle(rack);
    this.version = Math.max(this.version, this.released) + (this.version > this.released ? 0 : 1);
    this.rollout = "canary";
    this.cycle++;
    const canary = this.racks[0]!;
    if (!canary.net) {
      this.tell("away");
      return;
    }
    this.tell("order");
    if (canary.doing === "idle") this.send(canary, 0.1);
  }

  private send(rack: Rack, delay: number): void {
    rack.doing = "waiting";
    rack.wait = delay + TRAVEL;
    rack.takes = this.version;
    rack.order = -delay - 0.001;
  }

  private settle(rack: Rack): void {
    rack.runs = rack.takes;
    rack.level = 0;
    rack.heat = 0;
    rack.doing = "idle";
  }

  toggle(i: number): void {
    this.play();
    if (this.racks[i]?.net) this.cut(i);
    else this.connect(i);
  }

  private cut(i: number): void {
    const rack = this.racks[i]!;
    rack.net = false;
    rack.order = -1;
    if (rack.doing === "rising" || rack.doing === "new") {
      rack.doing = "lost";
      rack.wait = GUARD;
      this.tell("lost", rack.runs, i);
      return;
    }
    if (rack.doing === "waiting") rack.doing = "idle";
    if (rack.doing === "cooling") this.settle(rack);
    if (rack.doing !== "draining") this.tell("cut", rack.runs, i);
  }

  private connect(i: number): void {
    const rack = this.racks[i]!;
    rack.net = true;
    if (rack.doing === "lost") {
      rack.doing = rack.level < 1 ? "rising" : "new";
      rack.wait = WATCH;
      this.tell("saved", rack.takes, i);
    } else if (rack.runs === this.released && !(i === 0 && this.rollout === "canary")) {
      this.tell("online", rack.runs, i);
    } else if (rack.runs < this.released) {
      this.tell("catching", this.released, i);
    } else this.tell("order");
  }

  step(dt: number): void {
    this.racks.forEach((rack, i) => this.stepRack(rack, i, dt));
    this.stepRollout(dt);
    this.stepAccident(dt);
  }

  private stepRack(rack: Rack, i: number, dt: number): void {
    if (rack.order !== -1) rack.order = rack.order > TRAVEL ? -1 : rack.order + dt;
    if (rack.net && rack.doing === "idle") {
      if (rack.runs < this.released) {
        this.send(rack, this.rollout === "wave" ? this.turn(i) : 0.5);
        rack.takes = this.released;
      } else if (i === 0 && this.rollout === "canary") this.send(rack, 0.3);
    }
    switch (rack.doing) {
      case "waiting":
        if ((rack.wait -= dt) <= 0) {
          rack.doing = "rising";
          rack.level = 0;
          rack.heat = 1;
        }
        break;
      case "rising": {
        // Fast at the bottom, slowing as it nears the top, the way a lock fills.
        const rate = 0.5 + 0.09 * Math.sin(i * 5.3);
        rack.level = Math.min(1, rack.level + dt * rate * (1.25 - 0.75 * rack.level));
        if (rack.level >= 1) {
          rack.doing = "new";
          rack.wait = WATCH;
          this.splash(i, 0.7);
          if (this.rollout === "rest" || (this.rollout === "done" && i > 0))
            this.tell("caught", rack.takes, i);
        }
        break;
      }
      case "new":
        // The rollout itself lets go of the canary, once it has seen it healthy.
        if (rack.takes <= this.released && (rack.wait -= dt) <= 0) rack.doing = "cooling";
        break;
      case "cooling":
        rack.heat -= dt / 1.5;
        if (rack.heat <= 0) this.settle(rack);
        break;
      case "lost":
        if ((rack.wait -= dt) <= 0) rack.doing = "draining";
        break;
      case "draining":
        rack.level -= dt * (0.25 + 0.75 * rack.level);
        if (rack.level <= 0) {
          rack.level = 0;
          rack.heat = 0;
          rack.doing = "idle";
          rack.takes = rack.runs;
          this.splash(i, 0.5);
          if (i === 0 && this.version > this.released) {
            this.tell("stop", rack.runs);
          } else this.tell("back", rack.runs, i);
        }
        break;
    }
  }

  /** Seconds the wave takes to reach a machine, out from the canary on both sides. */
  private turn(i: number): number {
    const around = Math.min(i, this.racks.length - i);
    return (around - 1) * 0.55 + 0.25 * Math.abs(Math.sin(i * 7.7));
  }

  private stepRollout(dt: number): void {
    const { racks } = this;
    const canary = racks[0]!;
    switch (this.rollout) {
      case "rest":
        if (!this.still && racks.every((rack) => rack.doing === "idle") && (this.clock -= dt) <= 0)
          this.deploy(false);
        break;
      case "canary":
        if (canary.doing === "new" && canary.takes === this.version) {
          this.rollout = "breath";
          this.clock = 1.3;
        }
        break;
      case "breath":
        if (canary.doing !== "new") this.rollout = "canary";
        else if ((this.clock -= dt) <= 0) {
          this.rollout = "wave";
          this.released = this.version;
          canary.wait = 0;
          this.tell("healthy");
        }
        break;
      case "wave": {
        const behind = racks.filter(
          (rack) => rack.runs < this.released && rack.doing !== "new" && rack.doing !== "cooling",
        );
        if (behind.some((rack) => rack.net || rack.doing !== "idle")) break;
        const left = behind.length;
        this.tell(left > 1 ? "most" : left ? "one" : "all", this.version, 0, left);
        this.rollout = "done";
        this.clock = 2.2;
        break;
      }
      case "done":
        if ((this.clock -= dt) <= 0) {
          this.rollout = "rest";
          this.clock = this.played ? 6 : 3.2;
        }
        break;
    }
  }

  /** Every other rollout one machine loses its network halfway, until the visitor plays. */
  private stepAccident(dt: number): void {
    if (this.played) return;
    if (this.accident < 0) {
      const i = 2 + (this.cycle % (this.racks.length - 3));
      const rack = this.racks[i]!;
      const due = this.cycle % 2 === 0 && this.broken !== this.cycle && this.rollout === "wave";
      if (due && rack.doing === "rising" && rack.level > 0.55) {
        this.accident = i;
        this.broken = this.cycle;
        this.repair = 2.4;
        this.cut(i);
        this.splash(i, 1);
      }
      return;
    }
    const rack = this.racks[this.accident]!;
    if (rack.doing === "idle" && !rack.net && (this.repair -= dt) <= 0) {
      this.connect(this.accident);
      this.accident = -1;
    }
  }

  /** Runs what is under way to its end at once, for a press on a page without motion. */
  finish(): void {
    for (let i = 0; i < 600; i++) {
      this.step(0.05);
      if (this.rollout === "rest" && this.racks.every((rack) => rack.doing === "idle")) break;
    }
  }

  /** One frame that tells the story, for a page without motion: halfway through a rollout. */
  pose(): void {
    this.version = this.released = FIRST_VERSION + 1;
    const levels = [1, 0.72, 0.4, 0, 0.2, 0.55, 0.86];
    this.racks.forEach((rack, i) => {
      rack.takes = this.version;
      rack.level = levels[i] ?? 0;
      rack.heat = 1;
      rack.doing = rack.level === 1 ? "new" : "rising";
      rack.wait = WATCH;
      if (rack.level === 0)
        Object.assign(rack, { doing: "idle", heat: 0, net: false, takes: rack.runs });
    });
    this.rollout = "wave";
    this.pass("healthy", this.version, 0, false);
  }
}
