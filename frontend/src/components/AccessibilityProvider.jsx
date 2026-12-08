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
  const [speechState, setSpeechState] = useState("idle");
  const [speechStatus, setSpeechStatus] = useState("");
  const speechSynthesisRef = useRef(null);
  const activeUtteranceRef = useRef(null);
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
    const wasReading = activeUtteranceRef.current !== null;
    speechSynthesisRef.current?.cancel();
    activeUtteranceRef.current = null;
    setSpeechState("idle");
    if (wasReading) setSpeechStatus("Read-aloud stopped.");
  }, []);

  useEffect(() => {
    const speechSynthesis = window.speechSynthesis;
    const supported =
      typeof window.SpeechSynthesisUtterance === "function" &&
      speechSynthesis &&
      typeof speechSynthesis.speak === "function";
    speechSynthesisRef.current = supported ? speechSynthesis : null;
    setSpeechAvailable(Boolean(supported));
    if (!supported) {
      setSpeechStatus("Read-aloud is not supported by this browser.");
    }
    return () => {
      speechSynthesis?.cancel();
      activeUtteranceRef.current = null;
    };
  }, []);

  useEffect(() => {
    stopReading();
  }, [location.pathname, stopReading]);

  const speakText = useCallback((value, options = {}) => {
    const text = typeof value === "string" ? value.trim() : "";
    const speechSynthesis = speechSynthesisRef.current;
    if (!speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") {
      setSpeechStatus("Read-aloud is not supported by this browser.");
      return false;
    }
    if (!text) {
      setSpeechStatus("There is no text available to read.");
      return false;
    }

    speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(text);
    if (options.voice) utterance.voice = options.voice;
    if (Number.isFinite(options.rate)) {
      utterance.rate = Math.max(0.1, Math.min(10, options.rate));
    }
    activeUtteranceRef.current = utterance;
    utterance.onstart = () => {
      if (activeUtteranceRef.current === utterance) {
        setSpeechState("speaking");
        setSpeechStatus("Reading aloud.");
        options.onStart?.();
      }
    };
    utterance.onboundary = (event) => {
      if (activeUtteranceRef.current === utterance) options.onBoundary?.(event);
    };
    utterance.onend = () => {
      if (activeUtteranceRef.current === utterance) {
        activeUtteranceRef.current = null;
        setSpeechState("idle");
        setSpeechStatus("Read-aloud finished.");
        options.onEnd?.();
      }
    };
    utterance.onerror = () => {
      if (activeUtteranceRef.current === utterance) {
        activeUtteranceRef.current = null;
        setSpeechState("idle");
        setSpeechStatus("The browser could not read this text aloud.");
        options.onError?.();
      }
    };
    setSpeechState("speaking");
    setSpeechStatus("Starting read-aloud.");
    speechSynthesis.speak(utterance);
    return true;
  }, []);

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
    if (speechSynthesisRef.current?.speaking) {
      speechSynthesisRef.current.pause();
      setSpeechState("paused");
      setSpeechStatus("Read-aloud paused.");
    }
  }, []);

  const resumeReading = useCallback(() => {
    if (speechSynthesisRef.current?.paused) {
      speechSynthesisRef.current.resume();
      setSpeechState("speaking");
      setSpeechStatus("Read-aloud resumed.");
    }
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
    speechState,
    speechStatus,
    speakText,
    readSelectionOrPage,
    pauseReading,
    resumeReading,
    stopReading,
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
