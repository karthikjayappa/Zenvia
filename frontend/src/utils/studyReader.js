const LIST_ITEM_PATTERN = /^((?:[-*•●▪◦‣⁃]|\d{1,3}[.)]|[A-Za-z][.)])\s+)/u;

export function extractPdfParagraphs(items) {
  const paragraphs = [];
  let lines = [];
  let line = "";
  let lineLastItem = null;
  let lastListParagraphIndex = null;
  let previousY = null;
  let previousHeight = 0;

  const finishLine = () => {
    const text = line
      .replace(/[\u00a0\u202f]/g, " ")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    line = "";
    lineLastItem = null;
    if (!text) return;
    if (LIST_ITEM_PATTERN.test(text)) {
      if (lines.length) paragraphs.push(lines.join(" "));
      lines = [];
      paragraphs.push(text);
      lastListParagraphIndex = paragraphs.length - 1;
    } else if (lastListParagraphIndex !== null) {
      paragraphs[lastListParagraphIndex] += ` ${text}`;
    } else {
      lines.push(text);
    }
  };
  const finishParagraph = () => {
    finishLine();
    if (lines.length) paragraphs.push(lines.join(" "));
    lines = [];
    lastListParagraphIndex = null;
  };

  for (const item of items) {
    if (typeof item.str !== "string" || !item.str) continue;
    const y = Number(item.transform?.[5]);
    const height =
      Math.hypot(Number(item.transform?.[2]) || 0, Number(item.transform?.[3]) || 0) ||
      previousHeight ||
      10;
    if (
      Number.isFinite(y) &&
      Number.isFinite(previousY) &&
      Math.abs(previousY - y) > Math.max(height, previousHeight) * 1.8
    ) {
      finishParagraph();
    }

    if (line && !/\s$/.test(line) && !/^\s/.test(item.str)) {
      const currentX = Number(item.transform?.[4]);
      const previousX = Number(lineLastItem?.transform?.[4]);
      const previousWidth = Number(lineLastItem?.width);
      const currentWidth = Number(item.width);
      const hasCoordinates =
        Number.isFinite(currentX) &&
        Number.isFinite(previousX) &&
        Number.isFinite(previousWidth);
      const gap = hasCoordinates
        ? item.dir === "rtl"
          ? previousX - (currentX + (Number.isFinite(currentWidth) ? currentWidth : 0))
          : currentX - (previousX + previousWidth)
        : Number.NaN;
      if (!Number.isFinite(gap) || gap > Math.max(0.5, height * 0.2)) {
        line += " ";
      }
    }
    line += item.str;
    lineLastItem = item;
    if (item.hasEOL) finishLine();
    if (Number.isFinite(y)) previousY = y;
    previousHeight = height;
  }
  finishParagraph();
  return paragraphs;
}

export function getReaderParagraphType(text) {
  const value = text.trim();
  const listItem = LIST_ITEM_PATTERN.exec(value);
  if (listItem) {
    return {
      type: "list-item",
      ordered: /^\d|^[A-Za-z][.)]/.test(listItem[1]),
      marker: listItem[1],
    };
  }
  const numberedHeading =
    /^(?:\d+(?:\.\d+)*|[IVX]+)\s+[A-Z][\w\s,:;()/-]{1,90}$/;
  const allCapsHeading =
    value.length <= 100 &&
    /[A-Z]/.test(value) &&
    value === value.toLocaleUpperCase() &&
    !/[.!?]$/.test(value);
  if (numberedHeading.test(value) || allCapsHeading) {
    const section = /^(\d+(?:\.\d+)+)\s+/.exec(value);
    return {
      type: "heading",
      level: section ? 3 : 2,
    };
  }
  const words = value.split(/\s+/);
  const titleCaseHeading =
    value.length <= 80 &&
    words.length >= 2 &&
    words.length <= 8 &&
    !/[.!?;:]$/.test(value) &&
    words.every((word) => {
      const cleanWord = word.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "");
      return (
        !cleanWord ||
        /^[A-Z][a-z]+$/.test(cleanWord) ||
        /^(and|or|the|of|to|a|an|in|for|on)$/i.test(cleanWord)
      );
    });
  if (titleCaseHeading) {
    return { type: "subheading", level: 3 };
  }
  return { type: "paragraph" };
}

export function getPageText(paragraphs) {
  return paragraphs.join("\n\n");
}

export function createSpeechItems(paragraphs, pageNumber, maxChunkLength = 3500) {
  const chunkLimit = Math.max(1, Math.floor(maxChunkLength) || 3500);
  const paragraphCount = paragraphs.filter((paragraph) => paragraph.trim()).length;
  const items = [];
  let pageOffset = 0;
  let sentenceIndexOffset = 0;
  let paragraphNumber = 0;

  paragraphs.forEach((paragraph, paragraphIndex) => {
    if (!paragraph.trim()) {
      pageOffset += paragraph.length + 2;
      return;
    }
    paragraphNumber += 1;
    const sentences = getSentenceSegments([paragraph]);
    let chunkOffset = 0;
    let chunkIndex = 0;
    while (chunkOffset < paragraph.length) {
      let end = Math.min(chunkOffset + chunkLimit, paragraph.length);
      if (end < paragraph.length) {
        const boundary = paragraph.lastIndexOf(" ", end);
        if (boundary > chunkOffset) end = boundary;
      }
      const text = paragraph.slice(chunkOffset, end).trim();
      const actualOffset = paragraph.indexOf(text, chunkOffset);
      if (!text || actualOffset < 0) break;
      items.push({
        text,
        page_number: pageNumber,
        paragraph_index: paragraphIndex,
        paragraph_number: paragraphNumber,
        paragraph_count: paragraphCount,
        paragraph_key: `${pageNumber}:${paragraphIndex}`,
        paragraph_offset: pageOffset,
        chunk_offset: actualOffset,
        chunk_index: chunkIndex,
        sentence_index_offset: sentenceIndexOffset,
        sentences,
      });
      chunkIndex += 1;
      chunkOffset = actualOffset + text.length;
      while (/\s/.test(paragraph[chunkOffset] || "")) chunkOffset += 1;
    }
    pageOffset += paragraph.length + 2;
    sentenceIndexOffset += sentences.length;
  });
  return items;
}

export function getSentenceSegments(paragraphs) {
  const segments = [];
  let paragraphOffset = 0;
  for (let paragraphIndex = 0; paragraphIndex < paragraphs.length; paragraphIndex += 1) {
    const text = paragraphs[paragraphIndex];
    const expression = /[^.!?]+(?:[.!?]+["')\]]*)?(?:\s+|$)/g;
    let match;
    while ((match = expression.exec(text))) {
      const sentence = match[0].trim();
      if (!sentence) continue;
      const leadingWhitespace = match[0].indexOf(sentence);
      const start = paragraphOffset + match.index + leadingWhitespace;
      segments.push({
        text: sentence,
        start,
        end: start + sentence.length,
        paragraphIndex,
      });
    }
    paragraphOffset += text.length + (paragraphIndex < paragraphs.length - 1 ? 2 : 0);
  }
  return segments;
}

function normalizeWithOffsets(text) {
  let normalized = "";
  const offsets = [];
  let inWhitespace = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (/\s/.test(character)) {
      if (!inWhitespace && normalized) {
        normalized += " ";
        offsets.push(index);
      }
      inWhitespace = true;
      continue;
    }
    normalized += character;
    offsets.push(index);
    inWhitespace = false;
  }
  return { normalized: normalized.trimEnd(), offsets };
}

export function findQuoteRange(text, anchor) {
  const exact = normalizeWithOffsets(anchor?.exact || "").normalized.trim();
  if (!exact) return null;
  const { normalized, offsets } = normalizeWithOffsets(text);
  const prefix = normalizeWithOffsets(anchor?.prefix || "").normalized;
  const suffix = normalizeWithOffsets(anchor?.suffix || "").normalized;
  let searchFrom = 0;
  const candidates = [];

  while (searchFrom < normalized.length) {
    const index = normalized.indexOf(exact, searchFrom);
    if (index < 0) break;
    const before = normalized.slice(Math.max(0, index - prefix.length), index);
    const after = normalized.slice(index + exact.length, index + exact.length + suffix.length);
    const prefixMatch = prefix ? commonSuffixLength(before, prefix) : 0;
    const suffixMatch = suffix ? commonPrefixLength(after, suffix) : 0;
    const rawStart = offsets[index];
    const rawEnd = offsets[index + exact.length - 1] + 1;
    candidates.push({
      start: rawStart,
      end: rawEnd,
      score: prefixMatch + suffixMatch,
    });
    searchFrom = index + Math.max(1, exact.length);
  }

  if (!candidates.length) return null;
  candidates.sort((left, right) => {
    if (right.score !== left.score) return right.score - left.score;
    const hintedStart = Number.isInteger(anchor?.start) ? anchor.start : -1;
    return Math.abs(left.start - hintedStart) - Math.abs(right.start - hintedStart);
  });
  return { start: candidates[0].start, end: candidates[0].end };
}

export function findTextRanges(text, query) {
  const search = normalizeWithOffsets(query || "").normalized.toLowerCase();
  if (!search) return [];
  const { normalized, offsets } = normalizeWithOffsets(text);
  const source = normalized.toLowerCase();
  const ranges = [];
  let searchFrom = 0;
  while (searchFrom < source.length) {
    const index = source.indexOf(search, searchFrom);
    if (index < 0) break;
    ranges.push({
      start: offsets[index],
      end: offsets[index + search.length - 1] + 1,
    });
    searchFrom = index + Math.max(1, search.length);
  }
  return ranges;
}

export function buildReaderTextSegments(
  text,
  paragraphOffset,
  annotations,
  searchQuery,
  activeSentenceRange,
  fullText = text,
) {
  const annotationRanges = annotations.flatMap((annotation) => {
    const range = findQuoteRange(fullText, annotation.anchor_data);
    if (!range) return [];
    const paragraphEnd = paragraphOffset + text.length;
    const start = Math.max(range.start, paragraphOffset);
    const end = Math.min(range.end, paragraphEnd);
    return end > start
      ? [{ start: start - paragraphOffset, end: end - paragraphOffset, annotation }]
      : [];
  });
  const ranges = [...annotationRanges];

  if (searchQuery.trim()) {
    for (const { start, end } of findTextRanges(text, searchQuery.trim())) {
      ranges.push({
        start,
        end,
        searchMatch: true,
      });
    }
  }

  const boundaries = new Set([0, text.length]);
  for (const range of ranges) {
    boundaries.add(Math.max(0, Math.min(text.length, range.start)));
    boundaries.add(Math.max(0, Math.min(text.length, range.end)));
  }
  if (activeSentenceRange) {
    boundaries.add(Math.max(0, Math.min(text.length, activeSentenceRange.start - paragraphOffset)));
    boundaries.add(Math.max(0, Math.min(text.length, activeSentenceRange.end - paragraphOffset)));
  }

  const ordered = [...boundaries].sort((a, b) => a - b);
  return ordered.slice(0, -1).map((start, index) => {
    const end = ordered[index + 1];
    return {
      text: text.slice(start, end),
      annotations: ranges
        .filter((range) => range.annotation && range.start <= start && range.end >= end)
        .map((range) => range.annotation),
      searchMatch: ranges.some(
        (range) => range.searchMatch && range.start <= start && range.end >= end,
      ),
      activeSentence:
        Boolean(activeSentenceRange) &&
        start + paragraphOffset >= activeSentenceRange.start &&
        end + paragraphOffset <= activeSentenceRange.end,
    };
  });
}

function commonSuffixLength(left, right) {
  let count = 0;
  while (
    count < left.length &&
    count < right.length &&
    left[left.length - count - 1] === right[right.length - count - 1]
  ) {
    count += 1;
  }
  return count;
}

function commonPrefixLength(left, right) {
  let count = 0;
  while (count < left.length && count < right.length && left[count] === right[count]) {
    count += 1;
  }
  return count;
}

export function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
