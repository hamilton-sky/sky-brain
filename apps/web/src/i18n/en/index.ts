// English, the source language: it holds every key, and its keys type every other language.
import { memory } from "./memory.ts";
import { settings } from "./settings.ts";
import { shell } from "./shell.ts";

export const en = { ...shell, ...settings, ...memory };

export type Key = keyof typeof en;
export type ShellKey = keyof typeof shell;
export type SettingsKey = keyof typeof settings;
export type MemoryKey = keyof typeof memory;
