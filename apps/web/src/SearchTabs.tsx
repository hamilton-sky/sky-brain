import { TextField } from "panel-frame-ui";
import { useId, type KeyboardEvent, type ReactNode } from "react";
import "./search-tabs.css";

function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC")
    .toLocaleLowerCase();
}

/** Search one item by its visible labels and identifiers. */
export function matchesSearch(
  query: string,
  ...fields: (string | null | undefined)[]
): boolean {
  const terms = normalizeSearch(query).trim().split(/\s+/);
  const text = normalizeSearch(fields.join(" "));
  return terms.every((term) => text.includes(term));
}

export function SearchTabs<T extends string>(props: {
  tabs: readonly (readonly [T, string])[];
  value: T;
  onChange: (tab: T) => void;
  tabLabel: string;
  searchLabel: string;
  searchable?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  children: ReactNode;
}) {
  const base = useId();
  const panelId = (tab: T) => `${base}-${tab}-panel`;
  const tabId = (tab: T) => `${base}-${tab}`;

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const size = props.tabs.length;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    let next: number;
    switch (event.key) {
      case "Home":
        next = 0;
        break;
      case "End":
        next = size - 1;
        break;
      case forward:
        next = (index + 1) % size;
        break;
      case back:
        next = (index + size - 1) % size;
        break;
      default:
        return;
    }
    const tab = props.tabs[next];
    if (!tab) return;
    event.preventDefault();
    document.getElementById(tabId(tab[0]))?.focus();
    props.onChange(tab[0]);
  }

  return (
    <div className="search-tabs">
      <div className="search-tabs-toolbar">
        <div
          className="search-tab-list"
          role="tablist"
          aria-label={props.tabLabel}
        >
          {props.tabs.map(([tab, label], index) => {
            const active = tab === props.value;
            return (
              <button
                key={tab}
                id={tabId(tab)}
                className="search-tab"
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={panelId(tab)}
                tabIndex={active ? 0 : -1}
                onClick={() => props.onChange(tab)}
                onKeyDown={(event) => move(event, index)}
              >
                {label}
              </button>
            );
          })}
        </div>
        {props.searchable !== false && (
          <div className="search-tabs-field">
            <TextField
              type="search"
              label={props.searchLabel}
              value={props.query}
              onChange={(event) => props.onQueryChange(event.target.value)}
            />
          </div>
        )}
      </div>
      {props.tabs.map(([tab]) => {
        const active = tab === props.value;
        return (
          <div
            key={tab}
            className="search-tab-panel"
            id={panelId(tab)}
            role="tabpanel"
            aria-labelledby={tabId(tab)}
            hidden={!active}
            tabIndex={active ? 0 : undefined}
          >
            {active && props.children}
          </div>
        );
      })}
    </div>
  );
}
