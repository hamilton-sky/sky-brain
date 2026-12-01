// Settings (D78): the person's own choices for how the app looks. Each applies the moment it is
// picked and is kept in this browser; the language also goes in a cookie, so the server's pages
// can render in it, and on the account, so the person's other devices follow
// (i18n/accountLanguage.ts).
import {
  Card,
  LanguageControl,
  PageHeader,
  ThemeControl,
} from "panel-frame-ui";
import { useT } from "./i18n/index.ts";
import "./settings.css";

export function Settings() {
  const t = useT();
  return (
    <>
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
      />
      <div className="settings">
        <Card className="setting">
          <LanguageControl label={t("settings.language")} />
          <p className="setting-hint">{t("settings.languageHint")}</p>
        </Card>
        <Card className="setting">
          <ThemeControl label={t("settings.theme")} />
          <p className="setting-hint">{t("settings.themeHint")}</p>
        </Card>
      </div>
    </>
  );
}
