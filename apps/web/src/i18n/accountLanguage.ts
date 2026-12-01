// The language on the account (D78), so a person's devices agree, and the last pick wins. A pick
// is saved to the account at once; while it is not saved (signed out, as on the sign-in page,
// or offline) it is marked unsaved. Opening the app sends an unsaved pick up, else takes the
// account's language.
import { useLocale } from "panel-frame-ui";
import { useEffect } from "react";
import { isLanguage } from "@sky-brain/shared/languages";
import { api, type Me } from "../api.ts";

/** Set while a pick is not on the account yet; the sign-in page's picker sets it too. */
export const UNSAVED_KEY = "sky-brain-lang-unsaved";

/** The account's language as last read or saved, so taking it does not save it again. */
let onAccount: string | null = null;

function markUnsaved(unsaved: boolean): void {
  try {
    if (unsaved) localStorage.setItem(UNSAVED_KEY, "1");
    else localStorage.removeItem(UNSAVED_KEY);
  } catch {
    // Storage refused: the pick still applies on this page.
  }
}

function isUnsaved(): boolean {
  try {
    return localStorage.getItem(UNSAVED_KEY) === "1";
  } catch {
    return false;
  }
}

/** LocaleProvider's onLanguageChange: keep the person's pick on the account. */
export function saveLanguage(language: string): void {
  if (language === onAccount || !isLanguage(language)) return;
  markUnsaved(true);
  api.saveSettings({ language }).then(
    () => {
      onAccount = language;
      markUnsaved(false);
    },
    () => {
      // Signed out or offline: the next sign-in sends it up.
    },
  );
}

/** What opening the app does: send an unsaved pick up, else take the account's language. */
export function onOpen(
  account: string | null,
  current: string,
  unsaved: boolean,
): "send" | "take" | "keep" {
  if (unsaved) return "send";
  return account !== null && account !== current ? "take" : "keep";
}

/** Once the person is known, does what onOpen says. */
export function useAccountLanguage(me: Me | undefined): void {
  const { language, setLanguage } = useLocale();
  const account = me?.settings?.language ?? null;
  const known = me !== undefined && me.kind === "human";
  useEffect(() => {
    if (!known) return;
    onAccount = account;
    const step = onOpen(account, language, isUnsaved());
    if (step === "send") saveLanguage(language);
    else if (step === "take" && account !== null) setLanguage(account);
    // Only when the account's answer arrives, not again on every later pick.
  }, [known, account]);
}
