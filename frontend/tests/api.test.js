import assert from "node:assert/strict";
import { test } from "node:test";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("refreshes a stale CSRF token and retries the mutation once", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  let csrfRequests = 0;
  globalThis.fetch = async (url, options = {}) => {
    requests.push({
      url,
      csrfToken: options.headers?.get("X-CSRF-Token"),
      credentials: options.credentials,
    });
    if (url === "/api/auth/csrf") {
      csrfRequests += 1;
      return jsonResponse({ csrf_token: csrfRequests === 1 ? "stale" : "fresh" });
    }
    if (options.headers.get("X-CSRF-Token") === "stale") {
      return jsonResponse({ error: "A valid CSRF token is required." }, 400);
    }
    return jsonResponse({
      user: { id: 1, name: "Student", email: "student@example.com" },
      csrf_token: "rotated",
    });
  };

  try {
    const { login } = await import("../src/services/api.js?csrf-retry-test");
    const result = await login("student@example.com", "safe-pass-123");

    assert.equal(result.user.email, "student@example.com");
    assert.equal(csrfRequests, 2);
    const loginRequests = requests.filter(({ url }) => url === "/api/auth/login");
    assert.deepEqual(
      loginRequests.map(({ csrfToken }) => csrfToken),
      ["stale", "fresh"],
    );
    assert.ok(loginRequests.every(({ credentials }) => credentials === "include"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("chatbot calls use the protected, conversation-scoped API", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({
      url,
      method: options.method || "GET",
      credentials: options.credentials,
      csrfToken: options.headers?.get("X-CSRF-Token"),
      body: options.body ? JSON.parse(options.body) : undefined,
    });
    if (url === "/api/auth/csrf") return jsonResponse({ csrf_token: "chat-token" });
    if (url.startsWith("/api/chatbot/history?") && options.method === "DELETE") {
      return jsonResponse({ deleted: 2 });
    }
    if (url === "/api/chatbot/message") return jsonResponse({ reply: "A small step." });
    return jsonResponse({ messages: [], retention_hours: 24, max_messages: 12 });
  };

  try {
    const {
      clearChatbotHistory,
      getChatbotHistory,
      sendChatbotMessage,
    } = await import("../src/services/api.js?chatbot-api-test");
    const conversationId = "a0b1c2d3-e4f5-4678-9012-abcdefabcdef";

    await getChatbotHistory(conversationId);
    await sendChatbotMessage(conversationId, "Help me focus.");
    await clearChatbotHistory(conversationId);

    assert.deepEqual(
      requests.filter(({ url }) => url.startsWith("/api/chatbot/")).map(
        ({ url, method, credentials, csrfToken }) => ({
          url,
          method,
          credentials,
          csrfToken,
        }),
      ),
      [
        {
          url: `/api/chatbot/history?conversation_id=${conversationId}`,
          method: "GET",
          credentials: "include",
          csrfToken: null,
        },
        {
          url: "/api/chatbot/message",
          method: "POST",
          credentials: "include",
          csrfToken: "chat-token",
        },
        {
          url: `/api/chatbot/history?conversation_id=${conversationId}`,
          method: "DELETE",
          credentials: "include",
          csrfToken: "chat-token",
        },
      ],
    );
    assert.deepEqual(
      requests.find(({ url }) => url === "/api/chatbot/message").body,
      { conversation_id: conversationId, message: "Help me focus." },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
