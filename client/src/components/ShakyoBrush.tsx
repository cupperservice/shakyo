"use client";
import { useEffect, useId, useRef, useState } from "react";
import Box from "@mui/material/Box";
import { SUMI_INK } from "@/lib/washi";

/*
 * 「写」「経」の字形は「衡山毛筆フォント行書」（書家 青柳衡山 揮毫、Version 2.1、武蔵システム配布
 * https://opentype.jp/kouzangyousho.htm）から取り出した輪郭。
 * 配布元の条件：無料で利用でき、商用利用・ロゴ等への利用も可（無保証）。
 * フォントのファイルは入れず、使う2文字の輪郭だけを SVG のパスで持つ。
 *
 * strokes は、字形に合わせて手で作った筆の通り道（一画ずつ、書き順どおりの中心線の点列）。
 * 座標はフォントの 1024 単位で、y は下向き。
 */
type Point = readonly [number, number];

const GLYPHS: readonly { char: string; d: string; strokes: readonly (readonly Point[])[] }[] = [
  {
    char: "写",
    d: "M548 861Q525 856 507.5 844Q490 832 470 827V823Q485 816 500.5 809.5Q516 803 529 791Q557 749 569 700Q581 651 592 599L554 595Q519 600 487 607Q455 614 419 614L406 612Q376 620 349.5 632.5Q323 645 298 660L287 684L293 705L286 706L284 713H289H282Q273 706 264.5 702.5Q256 699 245 696L233 698L204 685Q197 676 187.5 671Q178 666 171 655L163 647Q222 641 279 624Q336 607 395 595V578H402L422 581Q466 569 512 559.5Q558 550 603 543L609 525Q604 519 599.5 511.5Q595 504 599 495L601 483H594Q569 489 545 495Q521 501 497 514L494 534H485L446 507Q442 498 437.5 487.5Q433 477 430 468L448 456Q458 435 463.5 409Q469 383 470 356L457 327H462L471 329L473 293L469 214L478 207L526 265Q529 279 532 292Q535 305 535 321H545L572 317L575 288L582 289L586 291V296Q595 296 600.5 302.5Q606 309 612 312Q619 319 622 327Q625 335 625 346L606 373Q589 379 571 382.5Q553 386 534 391L513 459H520Q546 454 572 451.5Q598 449 621 445H626L632 449V444H635Q664 445 685.5 463Q707 481 732 492L742 512H731L709 505L688 517L680 537H700H730L775 543L791 541Q820 549 845.5 562.5Q871 576 895 590L904 608H895L894 613L885 615Q854 597 817 594.5Q780 592 744 584L754 573L677 570L666 572Q640 641 627 717.5Q614 794 573 858ZM285 367 271 357V352Q258 348 247 340.5Q236 333 223 329V324L218 323Q206 308 199.5 288Q193 268 194 248L208 244L222 175L226 176L240 185L248 191L249 185Q268 206 275 233.5Q282 261 281 290L278 302Q277 317 279.5 330.5Q282 344 287 358ZM698 272Q714 249 725.5 220.5Q737 192 745 164L711 160Q639 162 565.5 171.5Q492 181 426 207V212L400 224V229L380 236L366 230V223L335 216L334 207L329 204V164Q358 162 382 148.5Q406 135 436 136Q442 143 451 143.5Q460 144 469 144Q526 135 583 128.5Q640 122 701 121Q753 128 797.5 145.5Q842 163 879 198L883 214H874L871 223Q857 229 840 230.5Q823 232 807 234V238L771 248L754 259Q748 263 742 266.5Q736 270 727 267V264H714Z",
    strokes: [
      [[212, 198], [222, 275], [278, 372]],
      [[240, 215], [335, 195], [520, 168], [700, 158], [865, 212], [770, 218], [705, 285]],
      [[475, 235], [515, 300], [545, 340], [605, 325], [615, 370], [540, 395], [450, 410]],
      [[520, 335], [480, 400], [455, 470], [475, 515], [560, 490], [650, 480], [735, 525]],
      [[255, 712], [180, 668], [300, 630], [420, 615], [600, 580], [790, 575], [900, 625]],
      [[620, 545], [612, 640], [592, 740], [548, 815], [470, 855]],
    ],
  },
  {
    char: "経",
    d: "M766 941Q784 933 795 919.5Q806 906 816 891L823 877H828L833 872L840 845H821Q774 852 727 858Q680 864 634 872L629 879L624 886L609 889V884H602L574 810L587 795L604 793V773L597 763L577 756V751H572L567 739L560 736V729L550 726V719Q555 702 566 686Q577 670 592 655L643 623V606Q638 581 634.5 555.5Q631 530 634 502L643 475L656 470L658 461L685 443L698 436L702 429L725 404H730L754 372H759L764 350L730 347L700 355Q685 384 663 409Q641 434 621 458H616L604 478L597 480L594 488Q577 495 561 505Q545 515 528 517L525 512Q557 475 583 434.5Q609 394 634 352V342L567 335V333Q587 323 609 320.5Q631 318 651 310Q663 286 671.5 260Q680 234 685 207H678Q661 212 646 223Q631 234 614 244L611 249L602 251L587 234V229L552 205L550 192L562 185L567 187Q604 173 642 158Q680 143 720 136L781 155V160L794 163L798 175H796L786 200L769 237L762 239L739 286H734L730 308Q769 308 803.5 315.5Q838 323 867 345L870 357H877L880 372L870 387L833 397V402L806 409L789 424Q766 434 746.5 448.5Q727 463 707 478Q690 495 680 514.5Q670 534 666 557L680 611H698L734 606Q757 606 777.5 611Q798 616 816 630L823 658Q823 670 817 678.5Q811 687 803 697L796 699L794 707L786 709L779 724Q759 741 739.5 759.5Q720 778 707 798H739L833 790L880 795L892 793Q902 803 913 808Q924 813 936 818V822L949 827L954 842H958L961 857L954 872L887 889L885 896Q862 906 839 914.5Q816 923 794 936V933H789ZM269 886V882Q252 874 237 865.5Q222 857 208 845Q190 822 180.5 796.5Q171 771 163 744L173 741L218 771V776L240 786L277 827L294 859H291L289 872L272 874V886ZM636 754V749Q641 731 643.5 712.5Q646 694 646 675H638L609 702L606 731L611 746ZM331 744 296 739 267 704 259 677H262V675H277L333 707L343 729L336 744ZM688 714 717 672 725 667 732 648H712L695 653Q690 667 689 683Q688 699 683 714L685 717ZM414 702 405 697 390 699 380 694 375 682Q365 685 360 677.5Q355 670 348 665L331 648V643L323 640V635H318V633L323 630V626L321 618H343L414 655L424 685L414 687L412 697L417 702ZM235 626 230 623 225 613 218 611 205 571 208 564H213V554H208L205 544L230 534Q240 510 256 489Q272 468 282 443L289 438L323 365H318L247 441L215 463L203 480L173 500L168 517L156 520L146 507L136 458L141 456V448L139 443H149L151 434L163 426Q208 370 236 307Q264 244 269 173Q264 160 260.5 146.5Q257 133 254 118V121L316 182Q326 197 329.5 213Q333 229 331 249L326 264L316 266L291 308H286L272 340L264 342L227 409H232L254 397V392Q277 382 296.5 366Q316 350 333 330L338 313L348 310L355 313L363 308L402 315L405 325H410V330L387 347Q370 384 350.5 420Q331 456 309 490H304L296 510H301Q316 502 329.5 491Q343 480 360 475V483Q350 505 335.5 523.5Q321 542 301 559L247 601L245 623ZM390 534V525L392 512L368 443H375V438H380Q400 446 414.5 460.5Q429 475 439 493V502L424 520Z",
    strokes: [
      [[255, 140], [305, 230], [268, 330], [220, 420], [160, 490], [165, 525], [250, 450], [330, 380], [400, 335]],
      [[370, 340], [320, 420], [270, 500], [230, 570], [235, 630], [300, 570], [355, 500]],
      [[378, 462], [425, 505], [412, 540]],
      [[170, 770], [230, 830], [285, 885]],
      [[270, 705], [330, 752]],
      [[330, 645], [415, 702]],
      [[555, 215], [650, 178], [720, 160], [790, 185], [775, 250], [745, 300]],
      [[690, 225], [650, 320], [590, 430], [535, 530]],
      [[575, 352], [700, 337], [820, 345], [870, 382], [800, 420], [720, 470], [670, 530], [650, 600], [660, 680], [670, 760]],
      [[610, 790], [600, 740], [560, 745], [600, 680], [690, 640], [790, 645], [815, 690], [760, 735], [715, 770], [690, 830]],
      [[600, 885], [595, 840], [700, 825], [820, 815], [900, 825], [950, 860], [900, 890], [840, 920], [775, 955]],
    ],
  },
];

// 2文字とも収まる枠（フォントの座標）
const VIEW_BOX = "100 80 900 900";
// 輪郭に同じ色の線を重ねて、筆の線を太く見せる（フォントの座標の単位）
const THICKEN = 22;
// 筆先の太さ。通り道をこの太さでなぞったところだけ字が見える
const BRUSH_WIDTH = 125;

// 書く速さと間（秒）
const STROKE_GAP_S = 0.18; // 筆を離して次の画へ移る間
const CHAR_GAP_S = 0.5; // 「写」を書き終えて「経」を書き始めるまでの間
const MIN_DRAW_S = 1; // 間が長すぎても、画を書く時間はこれだけは取る

/** 点列を、なめらかな曲線（Catmull-Rom を3次ベジエにしたもの）の path にする */
function smoothPath(points: readonly Point[]): string {
  const [first] = points;
  if (!first) return "";
  let d = `M${first[0]},${first[1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const STROKE_PATHS = GLYPHS.map((glyph) => glyph.strokes.map(smoothPath));

/** 筆の入りと抜きを少しゆっくりにする */
function easeInOut(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

/**
 * 行書の毛筆で縦に書いた「写経」。筆で一画ずつ、書き順どおりに書いていくように現す。
 * size は1文字の一辺。
 */
export default function ShakyoBrush({
  size,
  startS,
  endS,
}: {
  size: { xs: number; md: number };
  /** 書き始める時刻（秒） */
  startS: number;
  /** 書き終える時刻（秒）。ほかの動き（トップの英文）と書き終わりをそろえるのに使う */
  endS: number;
}) {
  // url(#...) で参照できるよう、英数字だけにする
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const strokeRefs = useRef<(SVGPathElement | null)[][]>(GLYPHS.map(() => []));
  // 書き終えたら mask を外し、字の全体をそのまま見せる（通り道の取りこぼしを残さない）
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }
    // Safari でも途中が描き直されるよう、CSS アニメーションではなく JS で線を伸ばす
    const elements = strokeRefs.current.map((paths) => paths.filter((p): p is SVGPathElement => p !== null));
    const lengths = elements.map((paths) => paths.map((p) => p.getTotalLength()));
    const totalLength = lengths.flat().reduce((sum, l) => sum + l, 0);
    const schedule: { el: SVGPathElement; length: number; start: number; duration: number }[] = [];
    // 書き始めから書き終わりまでの時間から、間を引いた残りを、画の長さに比例して分ける
    const strokeCount = lengths.flat().length;
    const gaps = STROKE_GAP_S * Math.max(0, strokeCount - 1) + CHAR_GAP_S * (elements.length - 1);
    const drawTotal = Math.max(MIN_DRAW_S, endS - startS - gaps);
    let time = startS;
    elements.forEach((paths, charIndex) => {
      if (charIndex > 0) time += CHAR_GAP_S;
      paths.forEach((el, i) => {
        const length = lengths[charIndex]![i]!;
        const duration = (drawTotal * length) / totalLength;
        schedule.push({ el, length, start: time, duration });
        el.style.strokeDasharray = `${length} ${length}`;
        el.style.strokeDashoffset = `${length}`;
        time += duration;
        if (i < paths.length - 1) time += STROKE_GAP_S;
      });
    });
    const end = time;

    let frame = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - startedAt) / 1000;
      for (const { el, length, start, duration } of schedule) {
        const progress = Math.min(1, Math.max(0, (elapsed - start) / duration));
        // 端を丸くしているので、書き始める前の画は隠す（長さ0でも丸い点が出るため）
        el.style.visibility = progress > 0 ? "visible" : "hidden";
        el.style.strokeDashoffset = `${length * (1 - easeInOut(progress))}`;
      }
      if (elapsed < end) {
        frame = requestAnimationFrame(tick);
      } else {
        setDone(true);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startS, endS]);

  return (
    <Box
      role="img"
      aria-label="写経"
      // 親が縦書きでも、上から「写」「経」と並ぶよう横書きの向きで並べる
      sx={{ writingMode: "horizontal-tb", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}
    >
      {GLYPHS.map((glyph, charIndex) => {
        const maskId = `shakyo-brush${id}-${charIndex}`;
        return (
          <Box
            key={glyph.char}
            component="svg"
            viewBox={VIEW_BOX}
            aria-hidden
            sx={{ display: "block", width: size, height: size }}
          >
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="1100" height="1100">
                {STROKE_PATHS[charIndex]!.map((d, i) => (
                  <path
                    key={i}
                    ref={(el) => {
                      strokeRefs.current[charIndex]![i] = el;
                    }}
                    d={d}
                    fill="none"
                    stroke="#fff"
                    strokeWidth={BRUSH_WIDTH}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    // 書き始めるまでは見せない
                    visibility="hidden"
                  />
                ))}
              </mask>
            </defs>
            <path
              d={glyph.d}
              fill={SUMI_INK}
              stroke={SUMI_INK}
              strokeWidth={THICKEN}
              strokeLinejoin="round"
              mask={done ? undefined : `url(#${maskId})`}
            />
          </Box>
        );
      })}
    </Box>
  );
}
