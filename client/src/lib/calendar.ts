/** 月。month は 1〜12 */
export interface YearMonth {
  year: number;
  month: number;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** 日を「2027-01-03」の形にする。一覧に出す日時と同じく、端末の時間帯で見る */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 月を「2027-01」の形にする。その月の日の dayKey は、これで始まる */
export function monthKey({ year, month }: YearMonth): string {
  return `${year}-${pad(month)}`;
}

export function monthOf(date: Date): YearMonth {
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
  return monthOf(new Date(year, month - 1 + count, 1));
}

/** 月の日を、日曜始まりの週ごとに分ける。前後の月に当たるところは null */
export function monthWeeks({ year, month }: YearMonth): (number | null)[][] {
  const blanks = new Date(year, month - 1, 1).getDay();
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array<null>(blanks).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
