export function extractPdfParagraphs(items) {
  const paragraphs = [];
  let lines = [];
  let line = "";
  let previousY = null;
  let previousHeight = 0;

  const finishLine = () => {
    const text = line.replace(/\s+/g, " ").trim();
    if (text) lines.push(text);
    line = "";
  };
  const finishParagraph = () => {
    finishLine();
    if (lines.length) paragraphs.push(lines.join(" "));
    lines = [];
  };

  for (const item of items) {
    if (typeof item.str !== "string" || !item.str) continue;
    const y = Number(item.transform?.[5]);
    const height = Math.abs(Number(item.transform?.[3])) || previousHeight || 10;
    if (
      Number.isFinite(y) &&
      Number.isFinite(previousY) &&
      Math.abs(previousY - y) > Math.max(height, previousHeight) * 1.8
    ) {
      finishParagraph();
    }

    if (line && !/\s$/.test(line) && !/^\s/.test(item.str)) {
      line += " ";
    }
    line += item.str;
    if (item.hasEOL) finishLine();
    if (Number.isFinite(y)) previousY = y;
    previousHeight = height;
  }
  finishParagraph();
  return paragraphs;
}

export function getPageText(paragraphs) {
  return paragraphs.join("\n\n");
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
