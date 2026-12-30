/** お手本の英文。著作権の切れたものだけを、Project Gutenberg の本文と照らし合わせて載せる（docs/spec.md「お手本」） */
export interface CopyText {
  slug: string;
  /** 英文。詩のように行を分けるものは、行ごとに分ける */
  lines: string[];
  /** shakyo のために付けた訳 */
  translation: string;
  author: string;
  /** 作品名（『』「」を含む） */
  work: string;
}

export const COPY_TEXTS: readonly CopyText[] = [
  {
    slug: "sail-my-ship",
    lines: ["I'm not afraid of storms, for I'm learning how to sail my ship."],
    translation: "嵐はこわくない。自分の船の操り方を学んでいるところだから。",
    author: "ルイーザ・メイ・オルコット",
    work: "『若草物語』",
  },
  {
    slug: "octobers",
    lines: ["I'm so glad I live in a world where there are Octobers."],
    translation: "十月のある世界に生きていて、本当にうれしい。",
    author: "L. M. モンゴメリ",
    work: "『赤毛のアン』",
  },
  {
    slug: "looking-at-the-stars",
    lines: ["We are all in the gutter, but some of us are looking at the stars."],
    translation: "誰もがどぶの中にいる。けれど、星を見ている者もいる。",
    author: "オスカー・ワイルド",
    work: "『ウィンダミア卿夫人の扇』",
  },
  {
    slug: "trust-thyself",
    lines: ["Trust thyself: every heart vibrates to that iron string."],
    translation: "自分を信じよ。どの心も、その鉄の弦に共鳴する。",
    author: "ラルフ・ウォルドー・エマソン",
    work: "「自己信頼」",
  },
  {
    slug: "frittered-away",
    lines: ["Our life is frittered away by detail."],
    translation: "私たちの人生は、細かなことにすり減らされていく。",
    author: "ヘンリー・デイヴィッド・ソロー",
    work: "『ウォールデン』",
  },
  {
    slug: "thing-with-feathers",
    lines: ["Hope is the thing with feathers", "That perches in the soul,"],
    translation: "希望とは、羽のあるもの。魂にとまり、",
    author: "エミリー・ディキンソン",
    work: "「Hope」",
  },
  {
    slug: "best-of-times",
    lines: ["It was the best of times, it was the worst of times,"],
    translation: "それは最良の時代であり、最悪の時代であった。",
    author: "チャールズ・ディケンズ",
    work: "『二都物語』",
  },
  {
    slug: "to-be",
    lines: ["To be, or not to be, that is the question:"],
    translation: "生きるべきか、死ぬべきか、それが問題だ。",
    author: "ウィリアム・シェイクスピア",
    work: "『ハムレット』",
  },
  {
    slug: "you-do-not-observe",
    lines: ["You see, but you do not observe."],
    translation: "君は見ているが、観察していない。",
    author: "アーサー・コナン・ドイル",
    work: "「ボヘミアの醜聞」",
  },
  {
    slug: "begin-at-the-beginning",
    lines: ["Begin at the beginning, and go on till you come to the end: then stop."],
    translation: "始めから始めて、終わりまで続け、そこでやめなさい。",
    author: "ルイス・キャロル",
    work: "『不思議の国のアリス』",
  },
];

export function findText(slug: string): CopyText | undefined {
  return COPY_TEXTS.find((text) => text.slug === slug);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 今日のお手本。日本時間の日付で順に回すので、同じ日は誰が開いても同じ */
export function todaysText(now: number = Date.now()): CopyText {
  return COPY_TEXTS[Math.floor((now + JST_OFFSET_MS) / DAY_MS) % COPY_TEXTS.length]!;
}

/** 次のお手本。最後の次は最初に戻る */
export function nextText(slug: string): CopyText {
  const index = COPY_TEXTS.findIndex((text) => text.slug === slug);
  return COPY_TEXTS[(index + 1) % COPY_TEXTS.length]!;
}
