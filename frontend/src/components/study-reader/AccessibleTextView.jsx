import { useEffect, useMemo, useRef } from "react";
import {
  buildReaderTextSegments,
  getPageText,
  getReaderParagraphType,
  getSentenceSegments,
} from "../../utils/studyReader.js";

export default function AccessibleTextView({
  paragraphs,
  annotations,
  searchQuery,
  activeSentenceIndex,
  paragraphHighlighting,
  activeParagraphIndex,
  activeSpeechParagraphIndex,
  speechActive,
  onParagraphFocus,
  onSelectionChange,
  style,
}) {
  const activeSpeechParagraphRef = useRef(null);
  const sentences = useMemo(() => getSentenceSegments(paragraphs), [paragraphs]);
  const fullText = useMemo(() => getPageText(paragraphs), [paragraphs]);
  const activeSentence = sentences[activeSentenceIndex] || null;
  const paragraphOffsets = [];
  let offset = 0;
  for (let index = 0; index < paragraphs.length; index += 1) {
    paragraphOffsets.push(offset);
    offset += paragraphs[index].length + (index < paragraphs.length - 1 ? 2 : 0);
  }
  const blocks = [];
  paragraphs.forEach((text, index) => {
    const type = getReaderParagraphType(text);
    if (type.type === "list-item") {
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock?.type === type.type && lastBlock.ordered === type.ordered) {
        lastBlock.items.push(index);
      } else {
        blocks.push({ type: type.type, ordered: type.ordered, items: [index] });
      }
    } else {
      blocks.push({ type: type.type, index });
    }
  });

  useEffect(() => {
    if (speechActive) {
      activeSpeechParagraphRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [activeSpeechParagraphIndex, speechActive]);

  if (!paragraphs.length) return null;

  function renderParagraph(paragraphIndex) {
    const paragraph = paragraphs[paragraphIndex];
    const type = getReaderParagraphType(paragraph);
    const Tag =
      type.type === "heading" || type.type === "subheading"
        ? type.level === 3
          ? "h3"
          : "h2"
        : type.type === "list-item"
          ? "li"
          : "p";
    const activeForSpeech =
      speechActive && activeSpeechParagraphIndex === paragraphIndex;
    const segments = buildReaderTextSegments(
      paragraph,
      paragraphOffsets[paragraphIndex],
      annotations,
      searchQuery,
      activeSentence,
      fullText,
    );
    const content = segments.map((segment, segmentIndex) => {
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
      let segmentContent = (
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
        segmentContent = (
          <mark
            className="reader-annotation-mark"
            style={{ "--reader-highlight-color": colorFor(highlight.annotation_color) }}
          >
            {segmentContent}
          </mark>
        );
      }
      if (segment.searchMatch) {
        segmentContent = <mark className="reader-search-match">{segmentContent}</mark>;
      }
      return <span key={`${paragraphIndex}-${segmentIndex}`}>{segmentContent}</span>;
    });

    return (
      <Tag
        key={`${paragraphIndex}-${paragraph.slice(0, 24)}`}
        ref={activeForSpeech ? activeSpeechParagraphRef : undefined}
        className={[
          paragraphHighlighting && activeParagraphIndex === paragraphIndex
            ? "is-active-paragraph"
            : "",
          activeForSpeech ? "is-speaking-paragraph" : "",
        ].filter(Boolean).join(" ")}
        tabIndex={0}
        onFocus={() => onParagraphFocus(paragraphIndex)}
        onClick={() => onParagraphFocus(paragraphIndex)}
        aria-current={activeForSpeech ? "location" : undefined}
        data-paragraph-index={paragraphIndex}
      >
        {content}
      </Tag>
    );
  }

  return (
    <article
      className="reader-readable-content"
      style={style}
      aria-label="Accessible PDF text"
      onKeyUp={onSelectionChange}
    >
      {blocks.map((block, blockIndex) => {
        if (block.type === "list-item") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List className="reader-readable-list" key={`list-${blockIndex}`}>
              {block.items.map(renderParagraph)}
            </List>
          );
        }
        if (block.type === "heading") {
          return renderParagraph(block.index);
        }
        return renderParagraph(block.index);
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
