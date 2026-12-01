// English, the source language: it holds every key, and its keys type every other language.
import { app } from "./app.ts";
import { board } from "./board.ts";
import { common } from "./common.ts";
import { docs } from "./docs.ts";
import { memory } from "./memory.ts";
import { settings } from "./settings.ts";
import { shell } from "./shell.ts";

export const en = {
  ...common,
  ...shell,
  ...app,
  ...board,
  ...docs,
  ...settings,
  ...memory,
};

export type Key = keyof typeof en;
export type CommonKey = keyof typeof common;
export type ShellKey = keyof typeof shell;
export type AppKey = keyof typeof app;
export type BoardKey = keyof typeof board;
export type DocsKey = keyof typeof docs;
export type SettingsKey = keyof typeof settings;
export type MemoryKey = keyof typeof memory;
