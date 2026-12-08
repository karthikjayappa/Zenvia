import { useMemo } from "react";
import {
  buildReaderTextSegments,
  getPageText,
  getSentenceSegments,
} from "../../utils/studyReader.js";

export default function AccessibleTextView({
  paragraphs,
  annotations,
  searchQuery,
  activeSentenceIndex,
  paragraphHighlighting,
  activeParagraphIndex,
  onParagraphFocus,
  onSelectionChange,
  style,
}) {
  const sentences = useMemo(() => getSentenceSegments(paragraphs), [paragraphs]);
  const fullText = useMemo(() => getPageText(paragraphs), [paragraphs]);
  const activeSentence = sentences[activeSentenceIndex] || null;
  const paragraphOffsets = [];
  let offset = 0;
  for (let index = 0; index < paragraphs.length; index += 1) {
    paragraphOffsets.push(offset);
    offset += paragraphs[index].length + (index < paragraphs.length - 1 ? 2 : 0);
  }

  if (!paragraphs.length) return null;

  return (
    <article
      className="reader-readable-content"
      style={style}
      aria-label="Accessible PDF text"
      onKeyUp={onSelectionChange}
    >
      {paragraphs.map((paragraph, paragraphIndex) => {
        const segments = buildReaderTextSegments(
          paragraph,
          paragraphOffsets[paragraphIndex],
          annotations,
          searchQuery,
          activeSentence,
          fullText,
        );
        const isActiveParagraph = activeParagraphIndex === paragraphIndex;
        return (
          <p
            key={`${paragraphIndex}-${paragraph.slice(0, 24)}`}
            className={isActiveParagraph ? "is-active-paragraph" : ""}
            tabIndex={paragraphHighlighting ? 0 : undefined}
            onFocus={() => onParagraphFocus(paragraphIndex)}
            onClick={() => paragraphHighlighting && onParagraphFocus(paragraphIndex)}
            aria-label={
              paragraphHighlighting ? `Paragraph ${paragraphIndex + 1}` : undefined
            }
          >
            {segments.map((segment, segmentIndex) => {
              const annotationsForSegment = segment.annotations;
              const visualAnnotations = annotationsForSegment.filter(
                (annotation) => annotation.annotation_type !== "note",
              );
              const highlight = visualAnnotations.find(
                (annotation) => annotation.annotation_type === "highlight",
              );
              const underline = visualAnnotations.some(
                (annotation) => annotation.annotation_type === "underline",
              );
              let content = (
                <span
                  className={[
                    segment.activeSentence ? "is-active-sentence" : "",
                    underline ? "is-annotated-underline" : "",
                    annotationsForSegment.some(
                      (annotation) => annotation.annotation_type === "note",
                    )
                      ? "has-personal-note"
                      : "",
                  ].filter(Boolean).join(" ")}
                  title={annotationsForSegment
                    .map((annotation) => annotation.note)
                    .filter(Boolean)
                    .join("\n")}
                >
                  {segment.text}
                </span>
              );
              if (highlight) {
                content = (
                  <mark
                    className="reader-annotation-mark"
                    style={{ "--reader-highlight-color": colorFor(highlight.annotation_color) }}
                  >
                    {content}
                  </mark>
                );
              }
              if (segment.searchMatch) content = <mark className="reader-search-match">{content}</mark>;
              return <span key={`${paragraphIndex}-${segmentIndex}`}>{content}</span>;
            })}
          </p>
        );
      })}
    </article>
  );
}

function colorFor(color) {
  return {
    yellow: "rgba(255, 220, 0, .4)",
    blue: "rgba(77, 160, 255, .35)",
    pink: "rgba(255, 105, 180, .35)",
    green: "rgba(76, 175, 80, .35)",
  }[color] || "rgba(255, 220, 0, .4)";
}
