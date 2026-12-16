// Arabic (D78), right to left, typed against English; plural forms zero to many. Needs a native review.
import type { MessageCatalog } from "panel-frame-ui";
import type { Key } from "../en/index.ts";
import { agents } from "./agents.ts";
import { app } from "./app.ts";
import { approvals } from "./approvals.ts";
import { board } from "./board.ts";
import { brain } from "./brain.ts";
import { common } from "./common.ts";
import { docs } from "./docs.ts";
import { guide } from "./guide.ts";
import { insights } from "./insights.ts";
import { keepers } from "./keepers.ts";
import { memory } from "./memory.ts";
import { settings } from "./settings.ts";
import { shell } from "./shell.ts";

export const ar: MessageCatalog<Key> = {
  ...common,
  ...shell,
  ...app,
  ...board,
  ...approvals,
  ...agents,
  ...docs,
  ...keepers,
  ...brain,
  ...guide,
  ...settings,
  ...memory,
  ...insights,
};
