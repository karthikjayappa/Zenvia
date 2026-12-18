import assert from "node:assert/strict";
import { test } from "node:test";
import { createSpeechSequenceController } from "../src/utils/speechSequence.js";

class FakeUtterance {
  constructor(text) {
    this.text = text;
  }
}

class FakeSynthesis {
  utterances = [];
  cancelCount = 0;
  pauseCount = 0;
  resumeCount = 0;

  speak(utterance) {
    this.utterances.push(utterance);
  }

  cancel() {
    this.cancelCount += 1;
  }

  pause() {
    this.pauseCount += 1;
  }

  resume() {
    this.resumeCount += 1;
  }
}

function createHarness() {
  const synthesis = new FakeSynthesis();
  const snapshots = [];
  const controller = createSpeechSequenceController({
    synthesis,
    createUtterance: (text) => new FakeUtterance(text),
    onStateChange: (snapshot) => snapshots.push(snapshot),
  });
  return { controller, synthesis, snapshots };
}

function paragraph(text, page, index) {
  return {
    text,
    page_number: page,
    paragraph_index: index,
    paragraph_key: `${page}:${index}`,
  };
}

test("pause and resume keep the same utterance and position", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start([paragraph("First paragraph.", 1, 0), paragraph("Second.", 1, 1)], {
    autoAdvance: true,
  });
  const firstUtterance = synthesis.utterances[0];
  firstUtterance.onstart();

  assert.equal(controller.pause(), true);
  assert.equal(controller.resume(), true);
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(synthesis.pauseCount, 1);
  assert.equal(synthesis.resumeCount, 1);
  assert.deepEqual(
    snapshots.slice(-2).map(({ state }) => state),
    ["paused", "speaking"],
  );
});

test("page and document sequences advance by paragraph and stop at their scope", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start(
    [
      paragraph("Page one.", 1, 0),
      paragraph("Page two, paragraph one.", 2, 0),
      paragraph("Page two, paragraph two.", 2, 1),
    ],
    { autoAdvance: true },
  );

  synthesis.utterances[0].onend();
  synthesis.utterances[1].onend();
  synthesis.utterances[2].onend();

  assert.deepEqual(
    synthesis.utterances.map(({ text }) => text),
    ["Page one.", "Page two, paragraph one.", "Page two, paragraph two."],
  );
  assert.equal(snapshots.at(-1).state, "completed");
  assert.equal(snapshots.at(-1).item.page_number, 2);
});

test("selected-paragraph playback stops at the paragraph, while previous and next read adjacent paragraphs", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start(
    [
      paragraph("First.", 1, 0),
      paragraph("Selected.", 1, 1),
      paragraph("Third.", 1, 2),
    ],
    { startIndex: 1, autoAdvance: false },
  );
  synthesis.utterances[0].onend();
  assert.equal(snapshots.at(-1).state, "completed");
  assert.equal(synthesis.utterances.length, 1);

  assert.equal(controller.previousParagraph(), true);
  assert.equal(synthesis.utterances[1].text, "First.");
  assert.equal(controller.nextParagraph(), true);
  assert.equal(synthesis.utterances[2].text, "Selected.");
  assert.equal(controller.nextParagraph(), true);
  assert.equal(synthesis.utterances[3].text, "Third.");
  assert.equal(controller.nextParagraph(), false);
});

test("selected-paragraph playback finishes long paragraph chunks without advancing", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start(
    [
      { ...paragraph("First chunk.", 1, 0), chunk_index: 0 },
      { ...paragraph("Second chunk.", 1, 0), chunk_index: 1 },
      paragraph("Next paragraph.", 1, 1),
    ],
    { autoAdvance: false },
  );
  synthesis.utterances[0].onend();
  assert.equal(synthesis.utterances[1].text, "Second chunk.");
  synthesis.utterances[1].onend();

  assert.equal(snapshots.at(-1).state, "completed");
  assert.equal(synthesis.utterances.length, 2);
});

test("stop cancels queued speech and ignores late browser events", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start([paragraph("First.", 1, 0), paragraph("Second.", 1, 1)], {
    autoAdvance: true,
  });
  const canceledUtterance = synthesis.utterances[0];
  assert.equal(controller.stop(), true);
  canceledUtterance.onend();

  assert.equal(synthesis.cancelCount, 2);
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(snapshots.at(-1).state, "idle");
  assert.equal(snapshots.at(-1).item, null);
});

test("replacing playback invalidates the previous utterance callbacks", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start([paragraph("Old text.", 1, 0)], { autoAdvance: true });
  const oldUtterance = synthesis.utterances[0];
  controller.start([paragraph("New text.", 1, 0)], { autoAdvance: true });
  oldUtterance.onend();

  assert.equal(synthesis.utterances.length, 2);
  assert.equal(snapshots.at(-1).item.text, "New text.");
  assert.equal(snapshots.at(-1).state, "speaking");
});

test("speech errors are reported without advancing to another paragraph", () => {
  const { controller, synthesis, snapshots } = createHarness();
  controller.start([paragraph("First.", 1, 0), paragraph("Second.", 1, 1)], {
    autoAdvance: true,
  });
  synthesis.utterances[0].onerror({ error: "network" });

  assert.equal(snapshots.at(-1).state, "error");
  assert.match(snapshots.at(-1).status, /could not read/i);
  assert.equal(synthesis.utterances.length, 1);
});
