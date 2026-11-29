// Searches one part of the brain view: the server's word search for entries, the loaded goals for
// the Board.
import { useEffect, useState } from "react";
import { entriesApi } from "../api.ts";
import {
  entryItem,
  type BrainData,
  type Part,
  type PartItem,
} from "./brainData.ts";

/** Searches one part: the server's word search for entries, the loaded goals for the Board. */
export function useSearch(
  data: BrainData | null,
  part: Part | null,
  query: string,
) {
  const [results, setResults] = useState<PartItem[] | null>(null);
  useEffect(() => {
    const q = query.trim();
    if (!part || !q || !data) return setResults(null);
    if (part === "work") {
      const low = q.toLowerCase();
      return setResults(
        data.work.items.filter((i) => i.title.toLowerCase().includes(low)),
      );
    }
    let live = true;
    const t = setTimeout(() => {
      entriesApi.list(part, q, 20).then(
        (rows) => live && setResults(rows.map(entryItem)),
        () => live && setResults([]),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [data, part, query]);
  return results;
}
