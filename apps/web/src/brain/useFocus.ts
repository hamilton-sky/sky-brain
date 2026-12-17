// What Focus mode needs besides the brain data: the person's agents with what each is doing now,
// and their hats. Read when Focus opens and every 20 seconds while it stays open, so a Worker
// that picks up a task starts sending sparks without a reload.
import { useCallback, useEffect, useRef, useState } from "react";
import { POLL, usePolling } from "../usePolling.ts";
import {
  api,
  type AgentActivity,
  type AgentProfile,
  type Hat,
} from "../api.ts";
import { focusAgents, type FocusAgent } from "./focusModel.ts";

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
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const read = useCallback(() => {
    loadFocus().then(
      (d) => mounted.current && setData(d),
      () =>
        mounted.current && setData((old) => old ?? { agents: [], hats: [] }),
    );
  }, []);
  usePolling(read, POLL.brain, on);
  return data;
}
