"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Header from "@/components/Header";
import { loadTextWork } from "@/lib/text-works";
import { COPY_TEXTS } from "@/lib/texts";

type Status = "writing" | "finished";

/** お手本の一覧。ログインは要らない */
export default function TextsPage() {
  const [statuses, setStatuses] = useState<Record<string, Status>>({});

  // 書いたものはこの端末にあるので、画面に出てから読む
  useEffect(() => {
    const next: Record<string, Status> = {};
    for (const { slug } of COPY_TEXTS) {
      const work = loadTextWork(slug);
      if (work) next[slug] = work.finished ? "finished" : "writing";
    }
    setStatuses(next);
  }, []);

  return (
    <>
      <Header guest />
      <Container maxWidth="md" component="main" sx={{ py: 3, display: "grid", gap: 2 }}>
        <Typography component="h1" variant="h6">
          お手本
        </Typography>
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5 }}>
          {COPY_TEXTS.map((text) => {
            const status = statuses[text.slug];
            return (
              <Card key={text.slug} component="li">
                <CardActionArea component={Link} href={`/texts/${text.slug}`} sx={{ p: 2, display: "grid", gap: 0.75 }}>
                  <Typography lang="en" sx={{ fontFamily: "Georgia, serif", fontSize: 18 }}>
                    {text.lines.join(" ")}
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                    <Typography variant="caption" color="text.secondary">
                      {text.author}
                      {text.work}
                    </Typography>
                    {status && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color={status === "finished" ? "secondary" : "default"}
                        label={status === "finished" ? "書き終えた" : "書きかけ"}
                      />
                    )}
                  </Box>
                </CardActionArea>
              </Card>
            );
          })}
        </Box>
      </Container>
    </>
  );
}
