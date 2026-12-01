// What a failed request shows (D78): in English the server's own message, which names what went
// wrong; in another language the catalog's words for its code, when the catalog has them.
import { useLocale } from "panel-frame-ui";
import { useCallback } from "react";
import { ApiError } from "../api.ts";
import { en } from "./en/index.ts";
import { useT, type Key, type T } from "./index.ts";

function errorKey(err: unknown): Key | null {
  const code =
    err instanceof ApiError
      ? err.code
      : err instanceof TypeError
        ? "network"
        : null;
  const key = `error.${code}`;
  return code && Object.hasOwn(en, key) ? (key as Key) : null;
}

export function errorText(err: unknown, language: string, t: T): string {
  const message = err instanceof Error ? err.message : String(err);
  if (language.split("-")[0] === "en") return message;
  const key = errorKey(err);
  return key ? t(key) : message;
}

/** `errorText` in the person's language, for a component's catch. */
export function useErrorText(): (err: unknown) => string {
  const { language } = useLocale();
  const t = useT();
  return useCallback(
    (err: unknown) => errorText(err, language, t),
    [language, t],
  );
}
