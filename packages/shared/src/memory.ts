// The memory core (docs/vision/schema/MEMORY-SCHEMA.md): the
// enums, the strict request schemas and size caps of the entries and memories routes, and the
// wire `Memory` and `Entry`.
import { z } from "zod";
import type { AuthorKind } from "./enums.ts";
import { IdSchema } from "./scope.ts";

/** One `core` (About me) per person; many `long` (parts of Long-term memory) and `short` (Inboxes). */
export const MEMORY_LAYERS = ["core", "long", "short", "working"] as const;
export type MemoryLayer = (typeof MEMORY_LAYERS)[number];

/** D22: what sort of statement an entry is. */
export const KNOWLEDGE_KINDS = [
  "fact",
  "decision",
  "hypothesis",
  "observation",
  "external",
] as const;
export type KnowledgeKind = (typeof KNOWLEDGE_KINDS)[number];

/** D22: how far a person has vetted it. Only a person moves it to `approved` or `rejected`. */
export const TRUST_LEVELS = [
  "quarantined",
  "proposed",
  "approved",
  "rejected",
] as const;
export type TrustLevel = (typeof TRUST_LEVELS)[number];

/** D22: what the entry is about, separate from its kind. Optional. */
export const ENTRY_TOPICS = [
  "rule",
  "question",
  "answer",
  "lesson",
  "note",
  "artifact",
] as const;
export type EntryTopic = (typeof ENTRY_TOPICS)[number];

/**
 * D53, D54: which long-term memory system an entry belongs to (Tulving, Squire): what happened,
 * what is true, or how to do it. Optional; empty is "not sorted yet".
 */
export const MEMORY_TYPES = ["episodic", "semantic", "procedural"] as const;
export type MemoryType = (typeof MEMORY_TYPES)[number];

/** D54: the profile a procedural entry is a skill of. Same shape as an agent profile slug. */
export const ForAgentSchema = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,23}$/, "A profile's short id, like builder.");

/** Where the text came from. `web` and `import` make the kind `external`; `web` is quarantined. */
export const ENTRY_SOURCES = ["human", "agent", "web", "import"] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];

/** `writer`: the author wrote it. `fallback`: the server made it from the title and body. */
export const SUMMARY_SOURCES = ["writer", "fallback"] as const;
export type SummarySource = (typeof SUMMARY_SOURCES)[number];

export const MEMORY_CAPS = {
  name: 80,
  title: 200,
  bodyBytes: 16_384,
  summary: 600,
  questions: 3,
  question: 200,
  refs: 20,
  ref: 2_048,
  query: 500,
} as const;

/** How long an Inbox (short) entry stays in agents' default retrieval. */
export const INBOX_TTL_DAYS = 30;
export const SEARCH_LIMIT_DEFAULT = 10;
export const SEARCH_LIMIT_MAX = 50;
/** How much of the body the fallback summary takes. */
export const FALLBACK_SUMMARY_CHARS = 500;

const TOO_LARGE = { too_large: true };
const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;

const title = z.string().trim().min(1).max(MEMORY_CAPS.title);
const body = z
  .string()
  .min(1)
  .refine((s) => utf8Bytes(s) <= MEMORY_CAPS.bodyBytes, {
    message: `At most ${MEMORY_CAPS.bodyBytes} UTF-8 bytes.`,
    params: TOO_LARGE,
  });
const summary = z.string().trim().min(1).max(MEMORY_CAPS.summary);
const questions = z
  .array(z.string().trim().min(1).max(MEMORY_CAPS.question))
  .max(MEMORY_CAPS.questions);
const refs = z
  .array(z.string().min(1).max(MEMORY_CAPS.ref))
  .max(MEMORY_CAPS.refs);
// A memory's name is shown inside the fenced packet, so it is plain words only (R1-14).
const memoryName = z
  .string()
  .trim()
  .min(1)
  .max(MEMORY_CAPS.name)
  .regex(
    /^[\p{L}\p{N} _.,'()&-]+$/u,
    "Letters, digits, spaces and . , ' ( ) & - _ only.",
  );

/**
 * `POST /api/v1/entries` (capture). No `memory_id`: the default Inbox of `workspace_id`, or of
 * the caller's own brain. An agent must send `summary` (the owner's rule, 23 Nov); a person may
 * leave it out and the server writes a fallback. Trust, author and layer come from the server.
 */
export const CaptureRequestSchema = z.strictObject({
  memory_id: IdSchema.optional(),
  workspace_id: IdSchema.optional(),
  /** Selects the identity for a capture into a shared Inbox or Notebook. */
  identity_id: IdSchema.optional(),
  kind: z.enum(KNOWLEDGE_KINDS),
  topic: z.enum(ENTRY_TOPICS).optional(),
  title,
  body,
  summary: summary.optional(),
  questions: questions.optional(),
  refs: refs.optional(),
  source: z.enum(["web", "import"]).optional(),
  memory_type: z.enum(MEMORY_TYPES).optional(),
  for_agent: ForAgentSchema.optional(),
});
export type CaptureRequest = z.infer<typeof CaptureRequestSchema>;

/** `POST /api/v1/entries/:id/versions`: a person's new version. Nothing is edited in place. */
export const ReviseRequestSchema = z.strictObject({
  kind: z.enum(KNOWLEDGE_KINDS).optional(),
  topic: z.enum(ENTRY_TOPICS).nullable().optional(),
  title: title.optional(),
  body: body.optional(),
  summary: summary.optional(),
  questions: questions.optional(),
  refs: refs.optional(),
  memory_type: z.enum(MEMORY_TYPES).nullable().optional(),
  for_agent: ForAgentSchema.nullable().optional(),
});
export type ReviseRequest = z.infer<typeof ReviseRequestSchema>;

/**
 * Length of an entry's vector (D47): 1024, stored as `halfvec` (2 KB a row). Voyage's and
 * OpenAI's current embedding models and bge-m3 all give 1024, so the provider can change
 * without a migration; only a change of model needs the vectors made again.
 */
export const EMBEDDING_DIMS = 1024;

/** The layers that hold entries; the Board (working) is read with the board tools. */
export const ENTRY_LAYERS = ["core", "long", "short"] as const;

/**
 * `GET /api/v1/entries?q=`. Query values arrive as strings. Without `q`, a `layer` or
 * `memory_id` lists that place's newest entries, so "go through my Inbox" needs no guessed topic.
 */
export const SearchQuerySchema = z
  .strictObject({
    q: z.string().trim().min(1).max(MEMORY_CAPS.query).optional(),
    workspace_id: IdSchema.optional(),
    memory_id: IdSchema.optional(),
    /** One layer only: core (About me), long (Long-term memory) or short (Inboxes). */
    layer: z.enum(ENTRY_LAYERS).optional(),
    kind: z.enum(KNOWLEDGE_KINDS).optional(),
    /** One memory type only (D53). */
    type: z.enum(MEMORY_TYPES).optional(),
    trust: z.enum(TRUST_LEVELS).optional(),
    /** Only entries created after this time: a Keeper's cursor since its last run (D76). */
    since: z.iso.datetime({ offset: true }).optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(SEARCH_LIMIT_MAX)
      .default(SEARCH_LIMIT_DEFAULT),
  })
  .refine((v) => v.q !== undefined || v.layer || v.memory_id, {
    message: "Give q, or a layer or memory_id to list its newest entries.",
    path: ["q"],
  });
export type SearchQuery = z.infer<typeof SearchQuerySchema>;

/**
 * `POST /api/v1/memories`: a person adds an Inbox or a part of Long-term memory. About me is made
 * at sign-in.
 */
export const MemoryCreateRequestSchema = z.strictObject({
  workspace_id: IdSchema.optional(),
  identity_id: IdSchema.optional(),
  layer: z.enum(["long", "short"]),
  name: memoryName,
});
export type MemoryCreateRequest = z.infer<typeof MemoryCreateRequestSchema>;

/** `GET /api/v1/memories?workspace_id=`. */
export const MemoriesListQuerySchema = z.strictObject({
  workspace_id: IdSchema.optional(),
});

export interface Memory {
  id: string;
  workspace_id: string;
  layer: MemoryLayer;
  name: string;
  is_default: boolean;
  identity_id: string | null;
  created_at: string;
}

/** An entry as the API returns it. `body` and `versions` only on `GET /entries/:id`. */
export interface Entry {
  id: string;
  seq: number;
  workspace_id: string;
  memory_id: string;
  layer: MemoryLayer;
  kind: KnowledgeKind;
  topic: EntryTopic | null;
  memory_type: MemoryType | null;
  for_agent: string | null;
  trust: TrustLevel;
  title: string;
  summary: string;
  summary_source: SummarySource;
  questions: string[];
  refs: string[];
  version: number;
  author_kind: AuthorKind;
  author: string;
  on_behalf_of: string;
  source: EntrySource;
  quarantined_because: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  body?: string;
}

export interface EntryVersion {
  version: number;
  kind: KnowledgeKind;
  topic: EntryTopic | null;
  memory_type: MemoryType | null;
  for_agent: string | null;
  title: string;
  body: string;
  summary: string;
  summary_source: SummarySource;
  author_kind: AuthorKind;
  author: string;
  created_at: string;
}

/** The fallback summary: the title, then the body's start cut at a sentence or a word. */
export function fallbackSummary(entryTitle: string, entryBody: string): string {
  const flat = entryBody.replace(/\s+/g, " ").trim();
  let cut = flat.slice(0, FALLBACK_SUMMARY_CHARS);
  if (flat.length > FALLBACK_SUMMARY_CHARS) {
    const sentence = cut.lastIndexOf(". ");
    const word = cut.lastIndexOf(" ");
    cut =
      sentence > 100
        ? cut.slice(0, sentence + 1)
        : cut.slice(0, word > 0 ? word : cut.length);
  }
  return `${entryTitle.trim()}: ${cut}`.slice(0, MEMORY_CAPS.summary);
}

/** Up to 3 lessons on `POST /api/v1/tasks/:id/done`; each lands in the task's Inbox. */
export const LESSONS_MAX = 3;

/** A lesson a finished task proposes: a capture with a summary, in the task's own brain. */
export const LessonSchema = z.strictObject({
  kind: z.enum(KNOWLEDGE_KINDS),
  title,
  body,
  summary,
  questions: questions.optional(),
  refs: refs.optional(),
  memory_type: z.enum(MEMORY_TYPES).optional(),
  for_agent: ForAgentSchema.optional(),
});
export type Lesson = z.infer<typeof LessonSchema>;

/** `GET /api/v1/entries/context`: the context packet for a question, on demand (BOOK.md 13). */
export const ContextQuerySchema = z.strictObject({
  q: z.string().trim().min(1).max(MEMORY_CAPS.query),
  workspace_id: IdSchema.optional(),
  /** Only this memory type under Relevant (D53). */
  type: z.enum(MEMORY_TYPES).optional(),
});
export type ContextQuery = z.infer<typeof ContextQuerySchema>;

/** The context packet's budget: a few chunks with pointers, never a dump. */
export const PACKET_CAPS = {
  /** How you work here: the caller's approved procedural entries (D54). */
  skills: 5,
  aboutMe: 10,
  rules: 10,
  relevant: 4,
  chars: 6_000,
} as const;

/** One entry in a context packet: its summary and a pointer (`get` for the body). */
export interface PacketItem {
  id: string;
  kind: KnowledgeKind;
  topic: EntryTopic | null;
  memory_type: MemoryType | null;
  for_agent: string | null;
  trust: TrustLevel;
  layer: MemoryLayer;
  title: string;
  summary: string;
  author_kind: AuthorKind;
  author: string;
  source: EntrySource;
  created_at: string;
}

/** What `claim_task` hands the agent with its task. `text` is the fenced rendering. */
export interface ContextPacket {
  skills: PacketItem[];
  about_me: PacketItem[];
  rules: PacketItem[];
  relevant: PacketItem[];
  not_known: string[];
  text: string;
}
