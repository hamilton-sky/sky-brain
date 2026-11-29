// The brain view's Focus mode (BRAIN-MODEL.md part 8, D59): what one focused part shows. Its
// stars gather into clusters (memory types; goals on the Board), its Keepers circle on the inner
// orbit, and each hat is an arc on the outer orbit with that hat's Workers on it. Pure helpers,
// so the drawing (FocusCanvas.tsx) and the panel (FocusPanel.tsx) read the same model.
import { templateOf, type AgentPart } from "@sky-brain/shared/agent-templates";
import type { AgentActivity, AgentProfile, Hat } from "../api.ts";
import { MEMORY_TYPE_LIST, typeLabel, type MemoryType } from "../memoryType.ts";
import {
  PARTS,
  type BrainData,
  type Part,
  type PartData,
} from "./brainData.ts";

/** Memory type hues, as in the mock: episodic pink, semantic blue, procedural green. */
export const TYPE_HUE: Record<MemoryType | "unsorted", string> = {
  episodic: "#ff9fb8",
  semantic: "#8fc3ff",
  procedural: "#9be7a6",
  unsorted: "#a9aed8",
};

/** Hat colours when the person picked none, in the order hats were made. */
const HAT_HUES = ["#f0a54a", "#f07aa8", "#b48cff", "#6fc8ff", "#7fd3a0"];

export interface Cluster {
  key: string;
  label: string;
  count: number;
  hue: string;
}

export interface FocusAgent {
  id: string;
  slug: string;
  name: string;
  initials: string;
  kind: "keeper" | "worker";
  /** The part a Keeper looks after; Workers work in every part but Self-memory. */
  part: Part | null;
  hatId: string | null;
  job: string | null;
  instructions: string[];
  activity: AgentActivity | null;
}

export interface FocusHat {
  id: string;
  name: string;
  hue: string;
  workers: FocusAgent[];
}

const PART_OF: Record<AgentPart, Part> = {
  core: "core",
  long: "long",
  short: "short",
  working: "work",
};

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const two =
    words.length > 1
      ? `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`
      : name.slice(0, 2);
  return two.toUpperCase();
}

/** One star per entry (per task for goals), in the cluster it belongs to. */
export interface Star {
  cluster: number;
}

/**
 * The clusters of a focused part: the three memory types, plus "not sorted" when anything is;
 * on the Board, its three newest goals.
 */
export function clustersOf(
  data: PartData,
  lang?: "en" | "he",
): { clusters: Cluster[]; stars: Star[] } {
  if (data.part === "work") {
    const goals = data.items.slice(0, 3);
    return {
      clusters: goals.map((g) => ({
        key: g.id,
        label: g.title.length > 28 ? `${g.title.slice(0, 27)}…` : g.title,
        count: g.size,
        hue: "#8fe3d6",
      })),
      stars: goals.flatMap((g, i) =>
        Array.from({ length: Math.min(g.size, 40) }, () => ({ cluster: i })),
      ),
    };
  }
  const keys: (MemoryType | "unsorted")[] = [...MEMORY_TYPE_LIST];
  if (data.items.some((i) => i.type === null)) keys.push("unsorted");
  const clusters = keys.map((k) => ({
    key: k,
    label: typeLabel(k === "unsorted" ? null : k, lang),
    count: data.items.filter((i) => (i.type ?? "unsorted") === k).length,
    hue: TYPE_HUE[k],
  }));
  const stars = data.items.map((i) => ({
    cluster: keys.indexOf(i.type ?? "unsorted"),
  }));
  return { clusters, stars };
}

/** The person's agents, joined with their templates and what each is doing now. */
export function focusAgents(
  profiles: AgentProfile[],
  activity: Record<string, AgentActivity | undefined>,
): FocusAgent[] {
  return profiles.map((p) => {
    const t = templateOf(p.template ?? p.slug);
    const keeper = p.kind === "steward";
    return {
      id: p.id,
      slug: p.slug,
      name: p.display_name,
      initials: initials(p.display_name),
      kind: keeper ? "keeper" : "worker",
      part: keeper && t ? PART_OF[t.part] : null,
      hatId: keeper ? null : p.hat_id,
      job: t?.job ?? null,
      instructions: t?.instructions ?? [],
      activity: activity[p.id] ?? null,
    };
  });
}

/** The Keepers that circle a part: only you write Self-memory, so it has none. */
export function keepersOf(part: Part, agents: FocusAgent[]): FocusAgent[] {
  if (part === "core") return [];
  return agents.filter((a) => a.kind === "keeper" && a.part === part);
}

/** Each hat as an arc, with its Workers; Self-memory shows the arcs but no Workers. */
export function hatArcs(
  part: Part,
  hats: Hat[],
  agents: FocusAgent[],
): FocusHat[] {
  return hats.map((h, i) => ({
    id: h.id,
    name: h.name,
    hue: h.color ?? HAT_HUES[i % HAT_HUES.length]!,
    workers:
      part === "core"
        ? []
        : agents.filter((a) => a.kind === "worker" && a.hatId === h.id),
  }));
}

/** An agent is working now when it holds a task. */
export const isLive = (a: FocusAgent) => (a.activity?.doing.length ?? 0) > 0;

export interface FocusScene {
  part: Part;
  clusters: Cluster[];
  stars: Star[];
  keepers: FocusAgent[];
  hats: FocusHat[];
  /** The hat lens: one hat id, or null for all hats. */
  lens: string | null;
  picked: string | null;
  /** Star counts of the other parts, for the corners. */
  counts: Record<Part, number>;
}

/** Everything the focus drawing and panel show for one part. */
export function sceneOf(
  data: BrainData,
  part: Part,
  agents: FocusAgent[],
  hats: Hat[],
  pick: { lens: string | null; picked: string | null },
  lang?: "en" | "he",
): FocusScene {
  return {
    part,
    ...clustersOf(data[part], lang),
    keepers: keepersOf(part, agents),
    hats: hatArcs(part, hats, agents),
    ...pick,
    counts: Object.fromEntries(PARTS.map((p) => [p, data[p].count])) as Record<
      Part,
      number
    >,
  };
}
