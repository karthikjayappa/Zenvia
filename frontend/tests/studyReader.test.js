import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildReaderTextSegments,
  extractPdfParagraphs,
  createSpeechItems,
  findQuoteRange,
  findTextRanges,
  getPageText,
  getReaderParagraphType,
} from "../src/utils/studyReader.js";

test("extracts paragraph breaks and joins PDF text items into readable lines", () => {
  const paragraphs = extractPdfParagraphs([
    { str: "A first", transform: [1, 0, 0, 10, 0, 100], hasEOL: false },
    { str: "line.", transform: [1, 0, 0, 10, 30, 100], hasEOL: true },
    { str: "A second paragraph.", transform: [1, 0, 0, 10, 0, 70], hasEOL: true },
  ]);
  assert.deepEqual(paragraphs, ["A first line.", "A second paragraph."]);
  assert.equal(getPageText(paragraphs), "A first line.\n\nA second paragraph.");
});

test("joins PDF text fragments by measured spacing and keeps list items separate", () => {
  const paragraphs = extractPdfParagraphs([
    { str: "Inter", width: 20, transform: [1, 0, 0, 10, 0, 100], hasEOL: false },
    { str: "national", width: 40, transform: [1, 0, 0, 10, 20.8, 100], hasEOL: false },
    { str: "study", width: 25, transform: [1, 0, 0, 10, 68, 100], hasEOL: true },
    { str: "• First item", transform: [1, 0, 0, 10, 0, 85], hasEOL: true },
    { str: "• Second item", transform: [1, 0, 0, 10, 0, 75], hasEOL: true },
    { str: "\u00a0  x = 2, π.", transform: [1, 0, 0, 10, 0, 55], hasEOL: true },
  ]);
  assert.deepEqual(paragraphs, [
    "International study",
    "• First item",
    "• Second item",
    "x = 2, π.",
  ]);
  assert.deepEqual(getReaderParagraphType(paragraphs[1]), {
    type: "list-item",
    ordered: false,
    marker: "• ",
  });
  assert.deepEqual(getReaderParagraphType("1. Introduction"), {
    type: "list-item",
    ordered: true,
    marker: "1. ",
  });
  assert.deepEqual(getReaderParagraphType("CHAPTER TWO"), {
    type: "heading",
    level: 2,
  });
  assert.deepEqual(getReaderParagraphType("Study Skills"), {
    type: "subheading",
    level: 3,
  });
});

test("builds page-aware speech paragraphs and safely chunks long passages", () => {
  const items = createSpeechItems(
    ["First sentence. Second sentence.", "A second paragraph."],
    3,
    12,
  );
  assert.ok(items.length > 2);
  assert.ok(items.every((item) => item.page_number === 3));
  assert.deepEqual(
    [...new Set(items.map((item) => item.paragraph_key))],
    ["3:0", "3:1"],
  );
  assert.equal(items[0].paragraph_number, 1);
  assert.equal(items[0].paragraph_count, 2);
  assert.equal(
    items.filter((item) => item.paragraph_index === 0).map((item) => item.text).join(" "),
    "First sentence. Second sentence.",
  );
});

test("finds repeated quoted text using context and reports case-insensitive search ranges", () => {
  const text = "Start: a useful phrase. Later: a useful phrase.";
  const anchor = {
    exact: "a useful phrase",
    prefix: "Later: ",
    suffix: ".",
    start: 30,
  };
  assert.deepEqual(findQuoteRange(text, anchor), { start: 31, end: 46 });
  assert.deepEqual(findTextRanges("Study well, study kindly.", "STUDY"), [
    { start: 0, end: 5 },
    { start: 12, end: 17 },
  ]);
});

test("renders a saved annotation that spans two accessible paragraphs", () => {
  const paragraphs = ["alpha beta", "gamma delta"];
  const quote = "beta\n\ngamma";
  const anchor = {
    exact: quote,
    prefix: "alpha ",
    suffix: " delta",
    start: 6,
  };
  const annotation = {
    id: 8,
    anchor_data: anchor,
    annotation_type: "highlight",
    annotation_color: "blue",
  };
  const fullText = getPageText(paragraphs);

  const first = buildReaderTextSegments(
    paragraphs[0],
    0,
    [annotation],
    "",
    null,
    fullText,
  );
  const second = buildReaderTextSegments(
    paragraphs[1],
    12,
    [annotation],
    "",
    null,
    fullText,
  );
  assert.ok(first.some((segment) => segment.text === "beta" && segment.annotations.length));
  assert.ok(second.some((segment) => segment.text === "gamma" && segment.annotations.length));
});
