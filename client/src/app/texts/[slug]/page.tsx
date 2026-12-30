import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TextWriter from "@/components/TextWriter";
import { findText } from "@/lib/texts";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const text = findText((await params).slug);
  if (!text) return {};
  return {
    title: `${text.author}${text.work}の一文を書き写す | shakyo`,
    description: `${text.lines.join(" ")} ${text.translation}`,
  };
}

/** お手本を書く画面。ログインは要らない */
export default async function TextPage({ params }: Props) {
  const text = findText((await params).slug);
  if (!text) notFound();
  // お手本を移ったら、前の筆跡を持ち越さないよう作り直す
  return <TextWriter key={text.slug} text={text} />;
}
