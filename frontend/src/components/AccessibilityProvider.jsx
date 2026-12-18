import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import {
  getAccessibilityPreferences,
  updateAccessibilityPreferences,
} from "../services/api.js";
import { createSpeechSequenceController } from "../utils/speechSequence.js";

export const DEFAULT_ACCESSIBILITY_PREFERENCES = {
  font_size: "normal",
  high_contrast: false,
  distraction_free: false,
  simplified_reading: false,
};

const AccessibilityContext = createContext(null);

export function AccessibilityProvider({ user, children }) {
  const location = useLocation();
  const [preferences, setPreferences] = useState(
    DEFAULT_ACCESSIBILITY_PREFERENCES,
  );
  const [preferencesLoading, setPreferencesLoading] = useState(Boolean(user));
  const [preferencesError, setPreferencesError] = useState("");
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const [speechControlsAvailable, setSpeechControlsAvailable] = useState(false);
  const [speechState, setSpeechState] = useState("idle");
  const [speechStatus, setSpeechStatus] = useState("");
  const [speechPosition, setSpeechPosition] = useState(null);
  const [speechCanMovePrevious, setSpeechCanMovePrevious] = useState(false);
  const [speechCanMoveNext, setSpeechCanMoveNext] = useState(false);
  const speechControllerRef = useRef(null);
  const saveQueueRef = useRef(Promise.resolve());
  const userIdRef = useRef(user?.id);

  useEffect(() => {
    let active = true;
    userIdRef.current = user?.id;
    setPreferences(DEFAULT_ACCESSIBILITY_PREFERENCES);
    setPreferencesError("");
    if (!user) {
      setPreferencesLoading(false);
      return () => {
        active = false;
      };
    }

    setPreferencesLoading(true);
    getAccessibilityPreferences()
      .then(({ preferences: savedPreferences }) => {
        if (active) setPreferences(savedPreferences);
      })
      .catch((error) => {
        if (active) {
          setPreferencesError(
            `Your accessibility settings could not be loaded: ${error.message}`,
          );
        }
      })
      .finally(() => {
        if (active) setPreferencesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.fontSize = preferences.font_size;
    root.dataset.highContrast = String(preferences.high_contrast);
    root.dataset.distractionFree = String(preferences.distraction_free);
    root.dataset.simplifiedReading = String(preferences.simplified_reading);
  }, [preferences]);

  const stopReading = useCallback(() => {
    if (speechControllerRef.current) {
      speechControllerRef.current.stop();
    } else {
      setSpeechState("idle");
      setSpeechPosition(null);
      setSpeechCanMovePrevious(false);
      setSpeechCanMoveNext(false);
    }
  }, []);

  useEffect(() => {
    const speechSynthesis = window.speechSynthesis;
    const supported =
      typeof window.SpeechSynthesisUtterance === "function" &&
      speechSynthesis &&
      typeof speechSynthesis.speak === "function" &&
      typeof speechSynthesis.cancel === "function";
    setSpeechAvailable(Boolean(supported));
    setSpeechControlsAvailable(
      Boolean(
        supported &&
          typeof speechSynthesis.pause === "function" &&
          typeof speechSynthesis.resume === "function",
      ),
    );
    if (!supported) {
      setSpeechStatus("Read-aloud is not supported by this browser.");
      return undefined;
    }
    let active = true;
    const controller = createSpeechSequenceController({
      synthesis: speechSynthesis,
      createUtterance: (text) => new window.SpeechSynthesisUtterance(text),
      onStateChange: ({ state, status, item, canMovePrevious, canMoveNext }) => {
        if (!active) return;
        setSpeechState(state);
        setSpeechStatus(status);
        setSpeechPosition(
          item
            ? {
                page_number: item.page_number,
                paragraph_index: item.paragraph_index,
                paragraph_number: item.paragraph_number,
                paragraph_count: item.paragraph_count,
              }
            : null,
        );
        setSpeechCanMovePrevious(canMovePrevious);
        setSpeechCanMoveNext(canMoveNext);
      },
    });
    speechControllerRef.current = controller;
    return () => {
      active = false;
      controller.stop();
      if (speechControllerRef.current === controller) {
        speechControllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    stopReading();
  }, [location.pathname, stopReading]);

  const startSpeechSequence = useCallback((items, options = {}) => {
    const controller = speechControllerRef.current;
    if (!speechAvailable || !controller) {
      setSpeechStatus("Read-aloud is not supported by this browser.");
      return false;
    }
    return controller.start(items, options);
  }, [speechAvailable]);

  const speakText = useCallback((value, options = {}) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!speechAvailable || !speechControllerRef.current) {
      setSpeechStatus("Read-aloud is not supported by this browser.");
      return false;
    }
    if (!text) {
      setSpeechStatus("There is no text available to read.");
      return false;
    }
    return startSpeechSequence([{ text }], {
      ...options,
      onStart: () => options.onStart?.(),
      onBoundary: (_item, event) => options.onBoundary?.(event),
      onComplete: (state) => {
        if (state === "completed") options.onEnd?.();
      },
      onError: (error) => options.onError?.(error),
    });
  }, [speechAvailable, startSpeechSequence]);

  const readSelectionOrPage = useCallback(() => {
    const selection = window.getSelection?.()?.toString().trim();
    if (selection) return speakText(selection);

    const page = document.querySelector(".page-content");
    if (!page) {
      setSpeechStatus("There is no page content available to read.");
      return false;
    }
    const readablePage = page.cloneNode(true);
    readablePage
      .querySelectorAll(
        "button, form, input, select, textarea, nav, footer, script, style, " +
          "[aria-hidden='true'], .sr-only",
      )
      .forEach((element) => element.remove());
    return speakText(readablePage.innerText || readablePage.textContent);
  }, [speakText]);

  const pauseReading = useCallback(() => {
    speechControllerRef.current?.pause();
  }, []);

  const resumeReading = useCallback(() => {
    speechControllerRef.current?.resume();
  }, []);

  const moveSpeechPrevious = useCallback(() => {
    speechControllerRef.current?.previousParagraph();
  }, []);

  const moveSpeechNext = useCallback(() => {
    speechControllerRef.current?.nextParagraph();
  }, []);

  const savePreferences = useCallback((changes) => {
    const requestedUserId = userIdRef.current;
    if (!requestedUserId) {
      return Promise.reject(new Error("Sign in to save accessibility settings."));
    }
    setSavingPreferences(true);
    setPreferencesError("");

    const save = saveQueueRef.current.then(async () => {
      if (userIdRef.current !== requestedUserId) {
        throw new Error("Your sign-in changed before settings could be saved.");
      }
      const result = await updateAccessibilityPreferences(changes);
      if (userIdRef.current === requestedUserId) {
        setPreferences(result.preferences);
      }
      return result.preferences;
    });
    saveQueueRef.current = save.catch(() => undefined);
    return save
      .catch((error) => {
        setPreferencesError(`Your accessibility setting was not saved: ${error.message}`);
        throw error;
      })
      .finally(() => setSavingPreferences(false));
  }, []);

  const value = {
    preferences,
    preferencesLoading,
    preferencesError,
    savingPreferences,
    savePreferences,
    speechAvailable,
    speechControlsAvailable,
    speechState,
    speechStatus,
    speechPosition,
    speechCanMovePrevious,
    speechCanMoveNext,
    speakText,
    startSpeechSequence,
    readSelectionOrPage,
    pauseReading,
    resumeReading,
    stopReading,
    moveSpeechPrevious,
    moveSpeechNext,
  };

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error("useAccessibility must be used within AccessibilityProvider.");
  }
  return context;
}
