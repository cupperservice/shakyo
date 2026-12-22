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
