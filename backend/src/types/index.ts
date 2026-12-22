/** 筆跡の1点。x・y は canvas 上の座標（px）、t は書き始めからの経過ミリ秒、p は筆圧（0〜1） */
export interface Point {
  x: number;
  y: number;
  t: number;
  p: number;
}

/** 1画（ペンを下ろしてから上げるまで）の点の並び */
export type Stroke = Point[];

/** DynamoDB に置く手書き1件（PK=USER#{userId}, SK=WRITING#{id}） */
export interface WritingItem {
  PK: string;
  SK: string;
  id: string;
  /** タイトル。タイトルを入れる前に保存したものにはない */
  title?: string;
  width: number;
  height: number;
  createdAt: string;
  strokesKey: string;
  imageKey: string;
}

/** 一覧で返す1件 */
export interface WritingSummary {
  id: string;
  /** タイトル。タイトルを入れる前に保存したものは null */
  title: string | null;
  width: number;
  height: number;
  createdAt: string;
  imageUrl: string;
}

/** 詳細で返す1件 */
export interface WritingDetail extends WritingSummary {
  strokes: Stroke[];
}
