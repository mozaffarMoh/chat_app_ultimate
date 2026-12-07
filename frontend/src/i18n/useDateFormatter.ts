import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Locale } from "date-fns";
import { ar } from "date-fns/locale/ar";
import { enUS } from "date-fns/locale/en-US";
import { createDateFormatter } from "../utils/format";
import { isLanguage, type Language } from ".";

const DATE_LOCALES: Record<Language, Locale> = { en: enUS, ar };

/** Date formatter bound to the current UI language; re-created when the language changes. */
export function useDateFormatter() {
  const { t, i18n } = useTranslation();
  const language = isLanguage(i18n.language) ? i18n.language : "en";
  return useMemo(
    () =>
      createDateFormatter({
        locale: DATE_LOCALES[language],
        today: t("date.today"),
        yesterday: t("date.yesterday"),
        time: t("date.time"),
        dayThisYear: t("date.dayThisYear"),
        dayOtherYear: t("date.dayOtherYear"),
        listThisYear: t("date.listThisYear"),
        listOtherYear: t("date.listOtherYear"),
      }),
    [language, t],
  );
}
