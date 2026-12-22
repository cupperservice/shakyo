"use client";
import Box from "@mui/material/Box";
import PageCanvas from "./PageCanvas";
import type { Stroke } from "@/lib/handwriting";

interface Props {
  strokes: Stroke[];
  width: number;
  height: number;
  pageHeight: number;
}

/** 保存した筆跡を、ページごとに描き直して見せる（書き込みはできない） */
export default function WritingPages({ strokes, width, height, pageHeight }: Props) {
  const pageCount = Math.max(1, Math.round(height / pageHeight));
  return (
    <Box sx={{ display: "grid", gap: 2 }}>
      {Array.from({ length: pageCount }, (_, pageIndex) => (
        <PageCanvas
          key={pageIndex}
          strokes={strokes}
          pageIndex={pageIndex}
          width={width}
          pageHeight={pageHeight}
          guides={false}
        />
      ))}
    </Box>
  );
}
