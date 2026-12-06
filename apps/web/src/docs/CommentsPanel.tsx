// Comments beside the document, like Pathly's comments panel: select text in the document and
// write a note on it in a color, or a note on the whole text; resolve and reopen; delete. The
// comments are saved in sky-brain, so the model reads them with the document (MCP `get`).
import { Alert, Button } from "panel-frame-ui";
import { useState, type RefObject } from "react";
import {
  api,
  type CommentColor,
  type EntryComment,
} from "../api.ts";
import { useT } from "../i18n/index.ts";
import { useErrorText } from "../i18n/errors.ts";
import { useAgo } from "../i18n/time.ts";
import { passageIn } from "./highlight.ts";

const COLORS: CommentColor[] = ["yellow", "green", "blue", "purple", "orange"];
const BODY_MAX = 2000;
export const QUOTE_MAX = 500;

export function CommentsPanel(props: {
  entryId: string;
  text: string;
  comments: EntryComment[];
  meId: string;
  canWrite: boolean;
  quote: string | null;
  activeId: string | null;
  onClearQuote: () => void;
  onActive: (id: string | null) => void;
  onComments: (next: EntryComment[]) => void;
  composerRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [body, setBody] = useState("");
  const [color, setColor] = useState<CommentColor>("yellow");
  const [showResolved, setShowResolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const t = useT();
  const ago = useAgo();
  const errorText = useErrorText();

  const run = (work: () => Promise<EntryComment[]>, after?: () => void) => {
    setBusy(true);
    setError(null);
    work().then(
      (next) => {
        setBusy(false);
        props.onComments(next);
        after?.();
      },
      (e: unknown) => {
        setBusy(false);
        setError(e);
      },
    );
  };

  const add = () =>
    run(
      async () => [
        ...props.comments,
        await api.addComment(props.entryId, {
          body: body.trim(),
          color,
          ...(props.quote ? { quote: props.quote } : {}),
        }),
      ],
      () => {
        setBody("");
        props.onClearQuote();
      },
    );
  const resolve = (c: EntryComment) =>
    run(async () => {
      const done = await api.resolveComment(props.entryId, c.id, !c.resolved);
      return props.comments.map((x) => (x.id === done.id ? done : x));
    });
  const remove = (c: EntryComment) =>
    run(async () => {
      await api.deleteComment(props.entryId, c.id);
      return props.comments.filter((x) => x.id !== c.id);
    });

  const open = props.comments.filter((c) => !c.resolved);
  const shown = showResolved ? props.comments : open;
  return (
    <aside className="comments" aria-label={t("comments.title")}>
      <div className="comments-head">
        <h2>{t("comments.title")} {open.length > 0 && <span className="count">{open.length}</span>}</h2>
        {props.comments.length > open.length && (
          <button
            type="button"
            className="link-button"
            onClick={() => setShowResolved(!showResolved)}
          >
            {showResolved
              ? t("comments.hideResolved")
              : t("comments.showResolved", { count: props.comments.length - open.length })}
          </button>
        )}
      </div>
      {props.canWrite && <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) add();
        }}
      >
        {props.quote ? (
          <div className={`quote c-${color}`}>
            <span>
              “<bdi>{props.quote}</bdi>”
            </span>
            <button type="button" className="x" aria-label={t("comments.wholeDoc")} onClick={props.onClearQuote}>
              ✕
            </button>
          </div>
        ) : (
          <p className="muted small">{t("comments.selectHint")}</p>
        )}
        <textarea
          ref={props.composerRef}
          className="pf-input"
          rows={3}
          maxLength={BODY_MAX}
          placeholder={t("comments.placeholder")}
          aria-label={t("doc.comment")}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && body.trim()) {
              e.preventDefault();
              add();
            }
          }}
        />
        <div className="composer-row">
          <span className="swatches" role="radiogroup" aria-label={t("comments.color")}>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={t(`color.${c}`)}
                title={t(`color.${c}`)}
                className={`swatch c-${c}`}
                onClick={() => setColor(c)}
              />
            ))}
          </span>
          <Button type="submit" disabled={busy || !body.trim()}>
            {t("doc.comment")}
          </Button>
        </div>
      </form>}
      {error != null && <Alert tone="error">{errorText(error)}</Alert>}
      <ul className="comment-list">
        {shown.map((c) => (
          <li
            key={c.id}
            className={`comment c-${c.color}`}
            data-active={props.activeId === c.id || undefined}
            data-resolved={c.resolved || undefined}
          >
            {c.quote && (
              <button type="button" className="comment-quote" title={t("comments.showInDoc")} onClick={() => props.onActive(props.activeId === c.id ? null : c.id)}>
                “<bdi>{c.quote}</bdi>”
              </button>
            )}
            {c.quote && !passageIn(props.text, c.quote) && (
              <span className="muted small">{t("comments.changed")}</span>
            )}
            <p className="comment-body" dir="auto">
              {c.body}
            </p>
            <span className="comment-meta">
              {c.author === props.meId ? t("common.you") : c.author} · {ago(c.created_at, new Date())}
              {c.resolved && ` · ${t("comments.resolved")}`}
            </span>
            {props.canWrite && <span className="comment-acts">
              <button type="button" className="link-button" disabled={busy} onClick={() => resolve(c)}>
                {t(c.resolved ? "comments.reopen" : "comments.resolve")}
              </button>
              <button type="button" className="link-button danger" disabled={busy} onClick={() => remove(c)}>
                {t("comments.delete")}
              </button>
            </span>}
          </li>
        ))}
        {shown.length === 0 && <li className="muted small">{t("comments.none")}</li>}
      </ul>
    </aside>
  );
}
