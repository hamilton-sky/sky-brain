# Universal capture: scope (proposal, not built)

shammai's roadmap item 8 (2026-12-16): put documents, web pages, voice notes and conversations
into the brain from anywhere. This page scopes it so a later goal can build it in small steps. It
changes nothing yet; nothing here is a decision until the person approves it.

## The rule that shapes everything

sky-brain never calls a model except for embeddings (BUILD-PLAN, user decision 2026-11-13). So
the brain does not transcribe, summarise or read a PDF itself. The connected model (Claude, Codex,
Muse) does that work and sends the result through `capture`, as it does today. Universal capture
is therefore mostly about **where the material came from** and **keeping the original**, not about
new intelligence on the server.

## What exists today

- `capture` takes `title`, `body`, `summary`, `kind`, `refs` and `source` (`web` or `import`).
  `web` and `import` make the kind `external`; `web` text is quarantined (hard rule 6).
- Every write is secret-scanned and size-capped (64 kB JSON body).
- Goal documents (`attach_document`) hold longer markdown on a goal.

## Proposed steps

1. **Source on every capture.** Extend `source` to `web | import | document | voice |
   conversation | email`, plus `source_ref` (a URL, a file name, a conversation link) and
   `captured_at` (when the original happened, not when it was saved). `document`, `voice`,
   `conversation` and `email` stay the person's own words unless the agent says they are
   someone else's; `web` stays quarantined. One migration, the zod schema, a test per source
   for the trust rules.
2. **Recipes, not endpoints.** Book recipes `capture-page`, `capture-document`,
   `capture-voice-note`, `capture-conversation`: the agent reads or transcribes with its own
   tools, splits the material into a few entries (one claim or decision each), sets `source`
   and `source_ref`, and links them with `refs`. Lands in the Inbox as proposed; the Secretary
   routes it like any other item.
3. **Originals as attachments (later).** Large originals (a PDF, an audio file) go to object
   storage with a hash, size cap, type allow-list and a virus/secret scan, referenced from the
   entry. Needs a storage decision (Vercel Blob or S3) and a retention rule. Not needed for
   steps 1 and 2.
4. **Inbox from outside (later).** An email-in address or a share target on the phone app
   (PWA Web Share Target) that drops raw text into the Inbox as `import`, quarantined until an
   agent with the person's session processes it. Context, not execution: sky-brain stores it,
   it never acts on it.

## Health hooks (already built)

The health report (D82) flags claims without evidence and an Inbox backlog, so a burst of
captured material shows up on the Board's health card instead of rotting unseen.

## Open questions for the person

- Which sources first? Suggested: web pages and conversations (step 1 + 2), since agents can
  already read both.
- Keep originals at all, or only the agent's extracted entries plus a link?
