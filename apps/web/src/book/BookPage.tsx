// The Book shows the same chapters agents read, including the selected brain's live Contents.
import { Alert, Button, PageHeader, Skeleton, TextField } from "panel-frame-ui";
import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { api, type BookPage as Book } from "../api.ts";
import { Markdown } from "../docs/Markdown.tsx";
import { useErrorText } from "../i18n/errors.ts";
import { useT } from "../i18n/index.ts";
import { navigate, routePath, type Route } from "../router.ts";
import { indexBook, searchBook } from "./bookSearch.ts";
import "./book.css";

type SearchIndex =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; chapters: ReturnType<typeof indexBook> };

function chapterRoute(id: string): Route {
  return id === "contents" ? { page: "book" } : { page: "book", chapter: id };
}

export function BookPage({ chapter }: { chapter?: string }) {
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [query, setQuery] = useState("");
  const [indexRequest, setIndexRequest] = useState(0);
  const [index, setIndex] = useState<SearchIndex>({ state: "loading" });
  const searchId = useId();
  const article = useRef<HTMLElement>(null);
  const focusArticle = useRef(false);
  const t = useT();
  const errorText = useErrorText();
  const current = chapter ?? "contents";
  const searching = query.trim() !== "";

  useEffect(() => {
    let live = true;
    setError(null);
    api.book(chapter).then(
      (b) => live && setBook(b),
      (e: unknown) => live && setError(e),
    );
    return () => {
      live = false;
    };
  }, [chapter]);

  useEffect(() => {
    if (!indexRequest) return;
    let live = true;
    setIndex({ state: "loading" });
    api.bookSearchIndex().then(
      (chapters) => {
        if (live) setIndex({ state: "ready", chapters: indexBook(chapters) });
      },
      () => {
        if (live) setIndex({ state: "error" });
      },
    );
    return () => {
      live = false;
    };
  }, [indexRequest]);

  useEffect(() => {
    if (searching || book?.id !== current || !focusArticle.current) return;
    focusArticle.current = false;
    article.current?.focus({ preventScroll: true });
  }, [book, current, searching]);

  function openChapter(event: MouseEvent<HTMLAnchorElement>, id: string) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    setQuery("");
    focusArticle.current = true;
    navigate(chapterRoute(id));
  }

  const results =
    searching && index.state === "ready"
      ? searchBook(index.chapters, query)
      : [];
  return (
    <>
      <PageHeader title={t("book.title")} description={t("book.description")} />
      <div className="book-search">
        <TextField
          id={searchId}
          type="search"
          label={t("book.search")}
          value={query}
          onChange={(event) => {
            const value = event.target.value;
            setQuery(value);
            if (value.trim()) setIndexRequest((attempt) => attempt || 1);
          }}
        />
        {query && (
          <Button
            variant="secondary"
            onClick={() => {
              setQuery("");
              document.getElementById(searchId)?.focus();
            }}
          >
            {t("book.clearSearch")}
          </Button>
        )}
      </div>
      {!searching && error != null && (
        <Alert tone="error">{errorText(error)}</Alert>
      )}
      <div className="book">
        <nav className="book-chapters" aria-label={t("book.chapters")}>
          {(book?.chapters ?? []).map((c) => (
            <a
              key={c.id}
              href={routePath(chapterRoute(c.id))}
              className="book-chapter"
              aria-current={c.id === current ? "page" : undefined}
              onClick={(event) => openChapter(event, c.id)}
            >
              {c.title}
            </a>
          ))}
        </nav>
        {searching ? (
          <section className="book-results" aria-label={t("book.results")}>
            {index.state === "loading" ? (
              <p role="status">{t("book.searchLoading")}</p>
            ) : index.state === "error" ? (
              <>
                <Alert tone="error">{t("book.searchFailed")}</Alert>
                <Button
                  variant="secondary"
                  onClick={() => setIndexRequest((attempt) => attempt + 1)}
                >
                  {t("book.searchRetry")}
                </Button>
              </>
            ) : results.length === 0 ? (
              <p role="status">
                {t("book.noMatches", { query: query.trim() })}
              </p>
            ) : (
              <>
                <p className="muted" role="status">
                  {t("book.matchCount", { count: results.length })}
                </p>
                <ul className="book-result-list">
                  {results.map((result) => (
                    <li key={result.id}>
                      <a
                        href={routePath(chapterRoute(result.id))}
                        onClick={(event) => openChapter(event, result.id)}
                      >
                        {result.title}
                      </a>
                      {result.excerpt && (
                        <p dir="auto" className="muted">
                          {result.excerpt}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        ) : (
          <article
            className="book-text"
            ref={article}
            tabIndex={-1}
            aria-label={book?.chapters.find((c) => c.id === current)?.title}
          >
            {book && book.id === current ? (
              <Markdown source={book.markdown} />
            ) : (
              !error && <Skeleton className="loading" />
            )}
          </article>
        )}
      </div>
    </>
  );
}
