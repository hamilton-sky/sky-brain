// One layer of the brain on its own page (/brain/about-me, /brain/notebooks, /brain/inbox): what
// it is for, a search over it, and its entries, newest first. An entry opens as a document.
import { Alert, Badge, EmptyState, PageHeader, Skeleton } from "panel-frame-ui";
import { useEffect, useState } from "react";
import { entriesApi, type EntrySummary } from "../api.ts";
import { navigate, type EntryLayer } from "../router.ts";
import { agentLabel } from "./brainData.ts";
import { partName } from "./brainText.ts";
import { MemoryTypeChip } from "../MemoryTypeChip.tsx";
import { MEMORY_TYPE_LIST, typeLabel, type MemoryType } from "../memoryType.ts";
import { isKey, useT } from "../i18n/index.ts";
import { useErrorText } from "../i18n/errors.ts";
import { useAgo } from "../i18n/time.ts";
import "./brain.css";

export function LayerPage({ layer }: { layer: EntryLayer }) {
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<EntrySummary[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  /** The memory type chips (D56): all, one type, or not sorted yet. */
  const [type, setType] = useState<MemoryType | "unsorted" | "all">("all");
  const tr = useT();
  const ago = useAgo();
  const errorText = useErrorText();
  const name = partName(layer, tr);

  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        entriesApi.list(layer, query.trim() || undefined).then(
          (r) => live && (setRows(r), setError(null)),
          (e: unknown) => live && setError(e),
        );
      },
      query ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [layer, query]);

  const now = Date.now();
  const shown = (rows ?? []).filter((e) =>
    type === "all"
      ? true
      : type === "unsorted"
        ? e.memory_type === null
        : e.memory_type === type,
  );
  return (
    <>
      <PageHeader title={name} description={tr(`partAbout.${layer}`)} />
      <label className="bv-search layer-search">
        <span className="bv-sr">{tr("brain.search", { part: name })}</span>
        <input
          id="layer-search"
          type="search"
          placeholder={tr("brain.search", { part: name })}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div
        className="mt-filter"
        role="group"
        aria-label={tr("memoryType.label")}
      >
        {(["all", ...MEMORY_TYPE_LIST, "unsorted"] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`mt-chip mt-${t}`}
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            {t === "all"
              ? tr("common.all")
              : typeLabel(t === "unsorted" ? null : t, tr)}
            {rows && (
              <small>
                {" "}
                {t === "all"
                  ? rows.length
                  : rows.filter((e) =>
                      t === "unsorted"
                        ? e.memory_type === null
                        : e.memory_type === t,
                    ).length}
              </small>
            )}
          </button>
        ))}
      </div>
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      {rows === null ? (
        <Skeleton className="loading" />
      ) : shown.length === 0 ? (
        <EmptyState
          title={
            query
              ? tr("layer.noMatch", { query })
              : tr("layer.isEmpty", { part: name })
          }
          description={tr(layer === "core" ? "layer.coreEmpty" : "layer.empty")}
        />
      ) : (
        <ul className="layer-list">
          {shown.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                className="bv-item"
                onClick={() => navigate({ page: "doc", entryId: e.id })}
              >
                <span>
                  <bdi>{e.title}</bdi>
                  <small>
                    {[
                      isKey(`entryKind.${e.kind}`)
                        ? tr(`entryKind.${e.kind}`)
                        : e.kind,
                      e.author_kind === "agent"
                        ? agentLabel(e.author)
                        : tr("common.you"),
                      ago(e.created_at, now),
                    ].join(" · ")}
                  </small>
                  {e.summary && e.summary !== e.title && (
                    <small className="layer-summary" dir="auto">
                      {e.summary}
                    </small>
                  )}
                </span>
                <MemoryTypeChip type={e.memory_type} />
                <Badge tone={e.trust === "approved" ? "accent" : "neutral"}>
                  {tr(`trust.${e.trust}`)}
                </Badge>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
