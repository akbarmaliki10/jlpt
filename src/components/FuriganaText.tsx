import { Fragment, useMemo } from "react";
import { annotateFurigana } from "../core/furigana";

interface FuriganaTextProps {
  text: string;
  enabled?: boolean;
}

export function FuriganaText({ text, enabled = true }: FuriganaTextProps) {
  const segments = useMemo(
    () => (enabled ? annotateFurigana(text) : null),
    [text, enabled]
  );

  if (!enabled || !segments) {
    return <>{text}</>;
  }

  return (
    <>
      {segments.map((seg, i) =>
        seg.type === "ruby" ? (
          <ruby key={i} className="furigana" lang="ja">
            {seg.base}
            <rp>(</rp>
            <rt>{seg.reading}</rt>
            <rp>)</rp>
          </ruby>
        ) : (
          <Fragment key={i}>{seg.text}</Fragment>
        )
      )}
    </>
  );
}
