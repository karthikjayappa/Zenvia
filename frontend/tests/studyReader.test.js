import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildReaderTextSegments,
  extractPdfParagraphs,
  findQuoteRange,
  findTextRanges,
  getPageText,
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
