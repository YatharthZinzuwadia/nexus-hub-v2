/**
 * HEADLINE: a sentence set in the reading face. Words rise into place once,
 * each behind its own edge, so the line settles instead of performing.
 * Screen names use TraceText; everything a person would say uses this.
 */

import { Fragment, type CSSProperties } from "react";

interface HeadlineProps {
  children: string;
  /** Raise the words in when the text mounts */
  draw?: boolean;
  /** Words before this index are set back, so the rest carries the line */
  quietUntil?: number;
}

export function Headline({ children: text, draw = false, quietUntil = 0 }: HeadlineProps) {
  return text.split(" ").map((word, i) => (
    <Fragment key={i}>
      {i > 0 && " "}
      <span className={`${draw ? "headline-word" : ""} ${i < quietUntil ? "text-ink-3" : ""}`} style={{ "--n": i } as CSSProperties}>
        <span>{word}</span>
      </span>
    </Fragment>
  ));
}
