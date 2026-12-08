import { useEffect, useRef, useState } from "react";
import { useAuth } from "../components/AuthProvider.jsx";
import { useAccessibility } from "../components/AccessibilityProvider.jsx";
import PageHeader from "../components/PageHeader.jsx";
import {
  clearChatbotHistory,
  getChatbotHistory,
  sendChatbotMessage,
} from "../services/api.js";
import { MOOD_OPTIONS } from "../utils/moodAnalytics.js";

const WELCOME_MESSAGE =
  "Hi! I’m here to listen and help you think through academic challenges and everyday stress. What would you like to talk about?";

const SUGGESTED_PROMPTS = [
  "I'm feeling stressed about exams.",
  "I cannot concentrate on studying.",
  "I keep procrastinating.",
  "I feel overwhelmed by assignments.",
  "I need some motivation.",
];

export default function Chatbot() {
  const { user, refreshUser } = useAuth();
  const { speakText, speechAvailable } = useAccessibility();
  const [conversationId, setConversationId] = useState(() =>
    getConversationId(user.id),
  );
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState("");
  const [crisis, setCrisis] = useState(false);
  const [retentionHours, setRetentionHours] = useState(24);
  const [maxMessages, setMaxMessages] = useState(12);
  const [moodShareOpen, setMoodShareOpen] = useState(false);
  const [selectedMood, setSelectedMood] = useState("");
  const [storageWarning, setStorageWarning] = useState(false);
  const textareaRef = useRef(null);
  const endOfMessagesRef = useRef(null);
  const generationControllerRef = useRef(null);
  const storageKey = `zenvia.chatbot.conversation.${user.id}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getChatbotHistory(conversationId)
      .then((data) => {
        if (!active) return;
        setMessages(data.messages);
        setRetentionHours(data.retention_hours);
        setMaxMessages(data.max_messages);
      })
      .catch(async (requestError) => {
        if (!active) return;
        if (requestError.status === 401) {
          await refreshUser();
          return;
        }
        setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, historyVersion, refreshUser]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ block: "end" });
  }, [messages, sending]);

  async function handleSubmit(event) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || sending || loading || clearing) return;

    setSending(true);
    setError("");
    setCrisis(false);
    const controller = new AbortController();
    generationControllerRef.current = controller;
    const pendingUserId = "pending-user";
    const pendingAssistantId = "pending-assistant";
    const createdAt = new Date().toISOString();
    setMessages((current) => [
      ...current,
      {
        id: pendingUserId,
        role: "user",
        content: message,
        created_at: createdAt,
      },
      {
        id: pendingAssistantId,
        role: "assistant",
        content: "",
        created_at: createdAt,
      },
    ]);
    try {
      const data = await sendChatbotMessage(conversationId, message, {
        signal: controller.signal,
        onToken(token) {
          setMessages((current) =>
            current.map((item) =>
              item.id === pendingAssistantId
                ? { ...item, content: item.content + token }
                : item,
            ),
          );
        },
      });
      setMessages(data.messages);
      setRetentionHours(data.retention_hours);
      setMaxMessages(data.max_messages);
      setCrisis(data.crisis);
      setDraft("");
    } catch (requestError) {
      if (requestError.name === "AbortError") {
        setMessages((current) =>
          current.filter(
            (item) =>
              item.id !== pendingUserId && item.id !== pendingAssistantId,
          ),
        );
        try {
          const history = await getChatbotHistory(conversationId);
          setMessages(history.messages);
        } catch {
          setError("The response was stopped, but chat history could not be refreshed.");
        }
        return;
      }
      setMessages((current) =>
        current.filter(
          (item) =>
            item.id !== pendingUserId && item.id !== pendingAssistantId,
        ),
      );
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      generationControllerRef.current = null;
      setSending(false);
    }
  }

  function stopGeneration() {
    generationControllerRef.current?.abort();
  }

  async function handleClear() {
    if (sending || loading || clearing) return;
    setClearing(true);
    setError("");
    try {
      const nextConversationId = createConversationId();
      await clearChatbotHistory(conversationId);
      try {
        sessionStorage.setItem(storageKey, nextConversationId);
        setStorageWarning(false);
      } catch {
        setStorageWarning(true);
      }
      setConversationId(nextConversationId);
      setMessages([]);
      setDraft("");
      setCrisis(false);
      setSelectedMood("");
      setMoodShareOpen(false);
    } catch (requestError) {
      if (requestError.status === 401) {
        await refreshUser();
        return;
      }
      setError(requestError.message);
    } finally {
      setClearing(false);
    }
  }

  function choosePrompt(prompt) {
    setDraft(prompt);
    textareaRef.current?.focus();
  }

  function insertSelectedMood() {
    if (!selectedMood) return;
    setDraft((current) => {
      const message =
        `I’m feeling ${selectedMood} today. Could you help me think through what might help?`;
      return current.trim() ? `${current.trim()}\n\n${message}` : message;
    });
    setMoodShareOpen(false);
    textareaRef.current?.focus();
  }

  return (
    <>
      <PageHeader
        title="A supportive space"
        description="A place to reflect and find a next step, at your own pace."
      />

      <section className="chatbot-shell" aria-label="Zenvia student support chat">
        <header className="chatbot-header">
          <div>
            <p className="eyebrow">AI WELLNESS SUPPORT</p>
            <h2>Chat with Zenvia</h2>
            <p>Support for study challenges and everyday stress—not therapy.</p>
          </div>
          <button
            className="chatbot-clear-button"
            type="button"
            onClick={handleClear}
            disabled={loading || sending || clearing || messages.length === 0}
          >
            {clearing ? "Clearing…" : "Clear conversation"}
          </button>
        </header>

        <p className="chatbot-retention">
          Only the latest {maxMessages} messages are kept for up to {retentionHours}{" "}
          hours. Expired messages are purged at startup or the next chat request.
          Clear this conversation any time.
        </p>
        {storageWarning && (
          <p className="chatbot-retention" role="status">
            Your browser could not save this tab’s conversation ID. The cleared
            conversation is still removed, but a refresh may start a new chat.
          </p>
        )}

        <div
          className="chatbot-transcript"
          role="log"
          aria-label="Conversation messages"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {loading ? (
            <p className="chatbot-loading" role="status">Loading your conversation…</p>
          ) : messages.length ? (
            messages.map((message) => (
              <article
                className={`chat-message chat-message-${message.role}`}
                key={message.id}
                aria-label={`Message from ${message.role === "user" ? "you" : "Zenvia"}`}
              >
                <div className="chat-message-meta">
                  <strong>{message.role === "user" ? "You" : "Zenvia"}</strong>
                  <time dateTime={message.created_at}>
                    {formatMessageTime(message.created_at)}
                  </time>
                </div>
                <p>{message.content}</p>
                {message.role === "assistant" &&
                  message.id !== "pending-assistant" &&
                  speechAvailable && (
                    <button
                      className="chatbot-read-aloud"
                      type="button"
                      onClick={() => speakText(message.content)}
                      aria-label="Read this Zenvia response aloud"
                    >
                      Read aloud
                    </button>
                  )}
              </article>
            ))
          ) : (
            <div className="chatbot-welcome">
              <p>{WELCOME_MESSAGE}</p>
              <p className="chatbot-small-note">
                I’m an AI support tool, not a therapist. You can share as much or
                as little as you like.
              </p>
              <div className="chatbot-suggestions" aria-label="Suggested prompts">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    className="chatbot-prompt"
                    key={prompt}
                    type="button"
                    onClick={() => choosePrompt(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}
          {sending && (
            <p className="chatbot-thinking" role="status">
              <span className="chatbot-thinking-dot" aria-hidden="true" />
              {messages.some(
                (message) => message.id === "pending-assistant" && message.content,
              )
                ? "Zenvia is responding…"
                : "Zenvia is thinking…"}
            </p>
          )}
          <div ref={endOfMessagesRef} />
        </div>

        {crisis && (
          <p className="chatbot-crisis-note" role="alert">
            If you may be in immediate danger, contact your local emergency
            services or go to the nearest emergency department. Zenvia is not an
            emergency service.
          </p>
        )}
        {error && (
          <div className="error-message chatbot-error" role="alert">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setHistoryVersion((version) => version + 1)}
              disabled={loading || sending || clearing}
            >
              Reload chat
            </button>
          </div>
        )}

        <div className="chatbot-tools">
          <button
            className="chatbot-mood-button"
            type="button"
            aria-expanded={moodShareOpen}
            aria-controls="chatbot-mood-share"
            onClick={() => setMoodShareOpen((open) => !open)}
            disabled={loading || sending || clearing}
          >
            {moodShareOpen ? "Close mood sharing" : "Share a mood (optional)"}
          </button>
          {moodShareOpen && (
            <div className="chatbot-mood-share" id="chatbot-mood-share">
              <p>
                Your mood history and reflections are never read here. Choose a
                mood to insert only that label into your draft; nothing is sent
                until you review and press Send.
              </p>
              <label htmlFor="chatbot-selected-mood">Choose one mood</label>
              <select
                id="chatbot-selected-mood"
                value={selectedMood}
                onChange={(event) => setSelectedMood(event.target.value)}
              >
                <option value="">Select a mood</option>
                {MOOD_OPTIONS.map(({ value }) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={insertSelectedMood}
                disabled={!selectedMood || sending || loading}
              >
                Insert selected mood in my draft
              </button>
            </div>
          )}
        </div>

        <form className="chatbot-composer" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="chatbot-message">
            Your message
          </label>
          <textarea
            id="chatbot-message"
            ref={textareaRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder="Type a message…"
            disabled={loading || sending || clearing}
            aria-describedby="chatbot-input-help"
          />
          <div className="chatbot-composer-actions">
            <span id="chatbot-input-help">{draft.length}/2000</span>
            {sending && (
              <button type="button" onClick={stopGeneration}>
                Stop response
              </button>
            )}
            <button
              type="submit"
              disabled={!draft.trim() || loading || sending || clearing}
            >
              {sending ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}

function getConversationId(userId) {
  const key = `zenvia.chatbot.conversation.${userId}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (isUuid(existing)) return existing;
    const conversationId = createConversationId();
    sessionStorage.setItem(key, conversationId);
    return conversationId;
  } catch {
    return createConversationId();
  }
}

function createConversationId() {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error("Secure conversation IDs are not available in this browser.");
  }
  return globalThis.crypto.randomUUID();
}

function isUuid(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function formatMessageTime(value) {
  if (typeof value !== "string") return "";
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const date = new Date(hasTimezone ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
