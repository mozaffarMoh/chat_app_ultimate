import { format, isSameDay, isToday, isYesterday, type Locale } from "date-fns";
import { enUS } from "date-fns/locale/en-US";

/** 75 -> "01:15", 3725 -> "1:02:05" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface DateFormatConfig {
  locale: Locale;
  today: string;
  yesterday: string;
  /** date-fns patterns */
  time: string;
  dayThisYear: string;
  dayOtherYear: string;
  listThisYear: string;
  listOtherYear: string;
}

export const ENGLISH_DATE_CONFIG: DateFormatConfig = {
  locale: enUS,
  today: "Today",
  yesterday: "Yesterday",
  time: "h:mm a",
  dayThisYear: "EEEE, d MMMM",
  dayOtherYear: "d MMMM yyyy",
  listThisYear: "d MMM",
  listOtherYear: "dd/MM/yy",
};

const parse = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

export type DateFormatter = ReturnType<typeof createDateFormatter>;

/** Locale-aware date helpers. Times use the 12-hour clock ("3:05 PM" / "3:05 م"). */
export function createDateFormatter(config: DateFormatConfig = ENGLISH_DATE_CONFIG) {
  const fmt = (date: Date, pattern: string) => format(date, pattern, { locale: config.locale });

  return {
    /** Time shown inside a message bubble. */
    messageTime(iso: string): string {
      const date = parse(iso);
      return date ? fmt(date, config.time) : "";
    },

    /** Label for the date separator between message groups. */
    dayLabel(iso: string, now = new Date()): string {
      const date = parse(iso);
      if (!date) return "";
      if (isToday(date)) return config.today;
      if (isYesterday(date)) return config.yesterday;
      return fmt(date, date.getFullYear() === now.getFullYear() ? config.dayThisYear : config.dayOtherYear);
    },

    /** Short timestamp for the conversation list. */
    listTime(iso: string | null, now = new Date()): string {
      const date = parse(iso);
      if (!date) return "";
      if (isSameDay(date, now)) return fmt(date, config.time);
      if (isYesterday(date)) return config.yesterday;
      return fmt(date, date.getFullYear() === now.getFullYear() ? config.listThisYear : config.listOtherYear);
    },
  };
}

export function isDifferentDay(a: string, b: string): boolean {
  return !isSameDay(new Date(a), new Date(b));
}
