function groupKey(item, index) {
  return item.paragraph_key ?? `speech-item:${index}`;
}

export function createSpeechSequenceController({
  synthesis,
  createUtterance,
  onStateChange = () => {},
}) {
  let generation = 0;
  let session = null;
  let activeUtterance = null;
  let state = "idle";

  function canMove(direction) {
    if (!session || ![-1, 1].includes(direction)) return false;
    const currentKey = groupKey(session.items[session.index], session.index);
    let index = session.index + direction;
    if (direction > 0) {
      while (
        index < session.items.length &&
        groupKey(session.items[index], index) === currentKey
      ) {
        index += 1;
      }
      return index < session.items.length;
    }
    if (index < 0) return false;
    const previousKey = groupKey(session.items[index], index);
    while (
      index > 0 &&
      groupKey(session.items[index - 1], index - 1) === previousKey
    ) {
      index -= 1;
    }
    return true;
  }

  function emit(nextState, status, item = null, index = -1) {
    state = nextState;
    onStateChange({
      state: nextState,
      status,
      item,
      index,
      total: session?.items.length || 0,
      canMovePrevious: canMove(-1),
      canMoveNext: canMove(1),
    });
  }

  function invalidateCurrent() {
    generation += 1;
    session = null;
    activeUtterance = null;
    synthesis.cancel();
  }

  function finish(stateAfter, status) {
    const item = session?.items[session.index] || null;
    const index = session?.index ?? -1;
    activeUtterance = null;
    emit(stateAfter, status, item, index);
    session?.options.onComplete?.(stateAfter);
  }

  function speakCurrent() {
    if (!session) return;
    const currentSession = session;
    const currentGeneration = generation;
    const index = currentSession.index;
    const item = currentSession.items[index];
    if (!item) {
      finish("completed", "Read-aloud finished.");
      return;
    }

    let utterance;
    try {
      utterance = createUtterance(item.text);
      if (currentSession.options.voice) {
        utterance.voice = currentSession.options.voice;
      }
      if (Number.isFinite(currentSession.options.rate)) {
        utterance.rate = Math.max(0.1, Math.min(10, currentSession.options.rate));
      }
    } catch (error) {
      activeUtterance = null;
      emit("error", `The text could not be prepared for speech: ${error.message}`, item, index);
      currentSession.options.onError?.(error);
      return;
    }

    activeUtterance = utterance;
    if (currentSession.lastStartedParagraph !== groupKey(item, index)) {
      currentSession.lastStartedParagraph = groupKey(item, index);
      currentSession.options.onItemStart?.(item, index, currentSession.items.length);
    }
    emit(
      "speaking",
      currentSession.options.statusForItem?.(item) || "Reading aloud.",
      item,
      index,
    );

    const isCurrent = () =>
      session === currentSession &&
      generation === currentGeneration &&
      activeUtterance === utterance;

    utterance.onstart = () => {
      if (isCurrent() && state !== "paused") {
        emit(
          "speaking",
          currentSession.options.statusForItem?.(item) || "Reading aloud.",
          item,
          index,
        );
        currentSession.options.onStart?.(item, index);
      }
    };
    utterance.onpause = () => {
      if (isCurrent() && state === "speaking") {
        emit("paused", "Read-aloud paused.", item, index);
      }
    };
    utterance.onresume = () => {
      if (isCurrent() && state === "paused") {
        emit(
          "speaking",
          currentSession.options.statusForItem?.(item) || "Reading aloud.",
          item,
          index,
        );
      }
    };
    utterance.onboundary = (event) => {
      if (isCurrent()) currentSession.options.onBoundary?.(item, event, index);
    };
    utterance.onend = () => {
      if (!isCurrent()) return;
      activeUtterance = null;
      const nextItem = currentSession.items[index + 1];
      const sameParagraph =
        nextItem &&
        groupKey(nextItem, index + 1) === groupKey(item, index);
      if (sameParagraph || (nextItem && currentSession.options.autoAdvance)) {
        currentSession.index += 1;
        speakCurrent();
        return;
      }
      finish("completed", "Reading completed.");
    };
    utterance.onerror = (event) => {
      if (!isCurrent()) return;
      activeUtterance = null;
      if (event?.error === "canceled" || event?.error === "interrupted") {
        session = null;
        emit("idle", "Read-aloud was interrupted.");
      } else {
        emit("error", "The browser could not read this text aloud.", item, index);
      }
      currentSession.options.onError?.(event);
    };

    try {
      synthesis.speak(utterance);
    } catch (error) {
      activeUtterance = null;
      emit("error", `The browser could not start speech: ${error.message}`, item, index);
      currentSession.options.onError?.(error);
    }
  }

  function start(items, options = {}) {
    const validItems = (Array.isArray(items) ? items : [])
      .filter((item) => typeof item?.text === "string" && item.text.trim())
      .map((item) => ({ ...item, text: item.text.trim() }));
    try {
      invalidateCurrent();
    } catch (error) {
      emit("error", `The previous speech could not be stopped: ${error.message}`);
      return false;
    }
    if (!validItems.length) {
      emit("error", "There is no text available to read.");
      return false;
    }

    const requestedIndex = Number.isInteger(options.startIndex) ? options.startIndex : 0;
    const startIndex = Math.max(0, Math.min(validItems.length - 1, requestedIndex));
    session = {
      items: validItems,
      index: startIndex,
      options,
      lastStartedParagraph: null,
    };
    generation += 1;
    speakCurrent();
    return true;
  }

  function pause() {
    if (!session || !activeUtterance || state !== "speaking") return false;
    try {
      synthesis.pause();
    } catch (error) {
      emit(
        "speaking",
        `Speech could not be paused: ${error.message}`,
        session.items[session.index],
        session.index,
      );
      return false;
    }
    emit("paused", "Read-aloud paused.", session.items[session.index], session.index);
    return true;
  }

  function resume() {
    if (!session || !activeUtterance || state !== "paused") return false;
    try {
      synthesis.resume();
    } catch (error) {
      emit(
        "paused",
        `Speech could not be resumed: ${error.message}`,
        session.items[session.index],
        session.index,
      );
      return false;
    }
    emit(
      "speaking",
      session.options.statusForItem?.(session.items[session.index]) || "Reading aloud.",
      session.items[session.index],
      session.index,
    );
    return true;
  }

  function moveParagraph(direction) {
    if (!canMove(direction)) return false;
    const currentKey = groupKey(session.items[session.index], session.index);
    let targetIndex = session.index + direction;
    if (direction > 0) {
      while (
        targetIndex < session.items.length &&
        groupKey(session.items[targetIndex], targetIndex) === currentKey
      ) {
        targetIndex += 1;
      }
    } else {
      const previousKey = groupKey(session.items[targetIndex], targetIndex);
      while (
        targetIndex > 0 &&
        groupKey(session.items[targetIndex - 1], targetIndex - 1) === previousKey
      ) {
        targetIndex -= 1;
      }
    }

    try {
      generation += 1;
      activeUtterance = null;
      synthesis.cancel();
    } catch (error) {
      emit("error", `Speech could not move to another paragraph: ${error.message}`);
      return false;
    }
    session.index = targetIndex;
    session.lastStartedParagraph = null;
    speakCurrent();
    return true;
  }

  function stop() {
    const wasActive = session !== null;
    try {
      invalidateCurrent();
    } catch (error) {
      emit("error", `Speech could not be stopped: ${error.message}`);
      return false;
    }
    emit("idle", wasActive ? "Read-aloud stopped." : "Ready to read.");
    return true;
  }

  return {
    start,
    pause,
    resume,
    stop,
    previousParagraph: () => moveParagraph(-1),
    nextParagraph: () => moveParagraph(1),
  };
}
