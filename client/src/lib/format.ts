const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** ISO 8601 の日時を「2026/12/22 18:30」の形にする */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

const timeFormat = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit" });

/** ISO 8601 の日時の時刻だけを「18:30」の形にする */
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

/** タイトルを入れる前に保存したものに出す名前 */
export const UNTITLED_LABEL = "（無題）";

export function displayTitle(title: string | null): string {
  return title ?? UNTITLED_LABEL;
}
