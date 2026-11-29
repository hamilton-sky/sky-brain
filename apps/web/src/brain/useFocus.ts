// What Focus mode needs besides the brain data: the person's agents with what each is doing now,
// and their hats. Read when Focus opens and every 20 seconds while it stays open, so a Worker
// that picks up a task starts sending sparks without a reload.
import { useEffect, useState } from "react";
import {
  api,
  type AgentActivity,
  type AgentProfile,
  type Hat,
} from "../api.ts";
import { focusAgents, type FocusAgent } from "./focusModel.ts";

const REFRESH_MS = 20_000;
/** Activity is one request per agent, so only the first 20 agents are read. */
const MAX_AGENTS = 20;

export interface FocusData {
  agents: FocusAgent[];
  hats: Hat[];
}

async function loadFocus(): Promise<FocusData> {
  const [{ profiles }, hats] = await Promise.all([api.agents(), api.hats()]);
  const some: AgentProfile[] = profiles.slice(0, MAX_AGENTS);
  const acts = await Promise.all(
    some.map((p) => api.agentActivity(p.id).catch(() => undefined)),
  );
  const activity: Record<string, AgentActivity | undefined> = {};
  some.forEach((p, i) => (activity[p.id] = acts[i]));
  return { agents: focusAgents(some, activity), hats };
}

export function useFocus(on: boolean): FocusData | null {
  const [data, setData] = useState<FocusData | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const read = () =>
      loadFocus().then(
        (d) => live && setData(d),
        () => live && setData((old) => old ?? { agents: [], hats: [] }),
      );
    void read();
    const t = setInterval(() => void read(), REFRESH_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [on]);
  return data;
}
