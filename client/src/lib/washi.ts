/**
 * 和紙と墨のスタイルで使う色と字体。トップページ・テーマ・手書きの紙で共通にする。
 */

/** 和紙の地 */
export const WASHI = "#f3ecdd";
/** 生成りの紙（カードや手書きの紙） */
export const KINARI = "#fcf8ef";
/** 墨 */
export const INK = "#2b2621";
/** 筆で書いた字の墨（茶色みのない、わずかに青みのある黒） */
export const SUMI_INK = "#1a1a1d";
/** 薄墨（補足の文字） */
export const INK_SOFT = "#6b6258";
/** 朱 */
export const VERMILION = "#b8402f";
/** 朱の罫線 */
export const RULE = "rgba(184, 64, 47, 0.28)";

/** ダークモード（墨の地に生成りの文字） */
export const SUMI = "#1d1a17";
export const SUMI_PAPER = "#29241f";
export const KINARI_TEXT = "#efe6d4";
export const KINARI_TEXT_SOFT = "#b3a893";
export const VERMILION_LIGHT = "#d9664f";
export const RULE_DARK = "rgba(217, 102, 79, 0.35)";

export const MINCHO = '"Hiragino Mincho ProN", "Yu Mincho", "YuMincho", "Noto Serif JP", serif';
/** iPad・Mac にある筆記体。ない環境では cursive に任せる */
export const SCRIPT = '"Snell Roundhand", "Apple Chancery", "Segoe Script", cursive';

/** SVG のノイズで作る、和紙の繊維のようなざらつき。alpha で濃さを変える */
function noiseTexture(alpha: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 ${alpha} 0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const WASHI_TEXTURE = noiseTexture(0.1);
export const SUMI_TEXTURE = noiseTexture(0.08);
