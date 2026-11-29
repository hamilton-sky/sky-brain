# 2. Layer: Self-memory

## What it is for

Self-memory is who the person is: name, languages, values, health facts they chose to keep, how they
like to work and to be answered. It is the brain's **self**. Everything else is read in its light:
a decision in Long-term memory means more when you know who made it and why.

## What is in it

Up to about 60 short entries, each a `fact` or a `rule` about the person, mostly semantic (who
they are) and procedural (how they like to work), with a few defining episodes ("Answers in Hebrew when I
write in Hebrew", "No meetings before 10"). There is exactly one Self-memory per person. It never
fades. Entries can be tagged with an identity (Parent, Engineer): you then see the shared part
plus your identity's part.

## How to use it

- **Read it first** when you act for the person: it is always in the context packet (`claim_task`,
  `context`), so you rarely need to search it.
- **Trust it over other layers** for facts about the person. If a Long-term memory entry contradicts it,
  tell the person.
- **Never write it.** Only the person edits Self-memory. If you learn something about them, capture it
  into the Inbox as a `fact` and say why it may belong in Self-memory; the person moves it.

## Its APIs (generated)

- **search** · read-only · `q`, `layer: "core"` → Self-memory entries with summaries.
- **context** · read-only · `q` → Self-memory comes first in every packet.
No write tool: Self-memory is people-only (hard rule 3).

## Recipe: answer "what do you know about me?"

1. `search { q: "<topic>", layer: "core" }`
2. Answer from approved entries only; name what is not there yet.
