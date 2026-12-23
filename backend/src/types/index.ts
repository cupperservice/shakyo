/**
 * 筆跡の1点。x・y は全ページを縦につなげた座標（px）、t は書き始めからの経過ミリ秒、p は筆圧（0〜1）
 */
export interface Point {
  x: number;
  y: number;
  t: number;
  p: number;
}

/**
 * 1画（ペンを下ろしてから上げるまで）。color は "#rrggbb"、width は筆圧をかける前の線の太さ（px）。
 * 色と太さを選べるようにする前は点の配列（Point[]）だけを保存していた（normalizeStoredStroke で直す）
 */
export interface Stroke {
  color: string;
  width: number;
  points: Point[];
}

/** 紙の罫線。four-line は英語のノートの4線、lined は横罫、plain は無地 */
export type Ruling = "four-line" | "lined" | "plain";

/** DynamoDB に置く手書き1件（PK=USER#{userId}, SK=WRITING#{id}） */
export interface WritingItem {
  PK: string;
  SK: string;
  id: string;
  /** タイトル。タイトルを入れる前に保存したものにはない */
  title?: string;
  width: number;
  height: number;
  /** 1ページの高さ。ページを分ける前に保存したもの（1ページだけ）にはない */
  pageHeight?: number;
  /** 罫線。罫線を選べるようにする前に保存したもの（4線）にはない */
  ruling?: Ruling;
  createdAt: string;
  /** 最後に編集した日時。編集していなければない */
  updatedAt?: string;
  /** 入っているグループの ID。未分類ならない */
  groupId?: string;
  strokesKey: string;
  imageKey: string;
}

/** 一覧で返す1件 */
export interface WritingSummary {
  id: string;
  /** タイトル。タイトルを入れる前に保存したものは null */
  title: string | null;
  width: number;
  /** 全ページを合わせた高さ */
  height: number;
  /** 1ページの高さ。画像は1ページ目（width × pageHeight） */
  pageHeight: number;
  /** 罫線。罫線を選べるようにする前に保存したものは four-line */
  ruling: Ruling;
  createdAt: string;
  /** 最後に編集した日時。編集していなければ null */
  updatedAt: string | null;
  /** 入っているグループの ID。未分類なら null */
  groupId: string | null;
  imageUrl: string;
}

/** 詳細で返す1件 */
export interface WritingDetail extends WritingSummary {
  strokes: Stroke[];
}

/** DynamoDB に置くグループ1件（PK=USER#{userId}, SK=GROUP#{id}）。グループの中にグループは作らない */
export interface GroupItem {
  PK: string;
  SK: string;
  id: string;
  name: string;
  createdAt: string;
}

/** 返すグループ1件 */
export interface Group {
  id: string;
  name: string;
  createdAt: string;
}
