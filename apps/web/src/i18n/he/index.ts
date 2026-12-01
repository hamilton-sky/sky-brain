// Hebrew (D78), from the glossary on the plan page; gender-neutral forms (nouns of action, not
// commands), so a button reads the same to everyone.
import type { MessageCatalog } from "panel-frame-ui";
import type { Key } from "../en/index.ts";
import { memory } from "./memory.ts";
import { settings } from "./settings.ts";
import { shell } from "./shell.ts";

export const he: MessageCatalog<Key> = { ...shell, ...settings, ...memory };
