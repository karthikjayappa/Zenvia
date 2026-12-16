import assert from "node:assert/strict";
import { test } from "node:test";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function chatbotStreamResponse() {
  const chunks = [
    "event: tok",
    'en\ndata: {"content":"A small "}\n\n',
    'event: token\ndata: {"content":"next step."}\n\n',
    'event: complete\ndata: {"reply":"A small next step.","crisis":false,',
    '"messages":[],"retention_hours":24,"max_messages":12}\n\n',
  ];
  const body = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(new TextEncoder().encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream" },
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
    if (url === "/api/chatbot/message") return chatbotStreamResponse();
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
    const streamedTokens = [];
    const result = await sendChatbotMessage(conversationId, "Help me focus.", {
      onToken: (token) => streamedTokens.push(token),
    });
    await clearChatbotHistory(conversationId);
    assert.equal(result.reply, "A small next step.");
    assert.deepEqual(streamedTokens, ["A small ", "next step."]);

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
      { conversation_id: conversationId, message: "Help me focus.", stream: true },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("progress requests include the selected period and browser timezone", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({
      url,
      credentials: options.credentials,
      timezone: options.headers?.get("X-Timezone"),
    });
    return jsonResponse({ period: "30d" });
  };

  try {
    const { getProgress } = await import("../src/services/api.js?progress-api-test");
    const result = await getProgress("30d");

    assert.equal(result.period, "30d");
    assert.deepEqual(requests, [{
      url: "/api/progress?period=30d",
      credentials: "include",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    }]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("accessibility preferences use the authenticated owner-scoped API", async () => {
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

    if (url === "/api/auth/csrf") return jsonResponse({ csrf_token: "a11y-token" });
    if (options.method === "PATCH") {
      return jsonResponse({
        preferences: {
          font_size: "large",
          high_contrast: true,
          distraction_free: false,
          simplified_reading: false,
        },
      });
    }
    return jsonResponse({
      preferences: {
        font_size: "normal",
        high_contrast: false,
        distraction_free: false,
        simplified_reading: false,
      },
    });
  };

  try {
    const {
      getAccessibilityPreferences,
      updateAccessibilityPreferences,
    } = await import("../src/services/api.js?a11y-api-test");
    const saved = await getAccessibilityPreferences();
    const updated = await updateAccessibilityPreferences({
      font_size: "large",
      high_contrast: true,
    });

    assert.equal(saved.preferences.font_size, "normal");
    assert.equal(updated.preferences.font_size, "large");
    assert.deepEqual(
      requests.filter(({ url }) => url === "/api/accessibility/preferences"),
      [
        {
          url: "/api/accessibility/preferences",
          method: "GET",
          credentials: "include",
          csrfToken: null,
          body: undefined,
        },
        {
          url: "/api/accessibility/preferences",
          method: "PATCH",
          credentials: "include",
          csrfToken: "a11y-token",
          body: { font_size: "large", high_contrast: true },
        },
      ],
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("study PDF uploads use authenticated multipart data with CSRF protection", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    if (url === "/api/auth/csrf") return jsonResponse({ csrf_token: "reader-token" });
    return jsonResponse({
      document: { id: "document-id", filename: "notes.pdf", total_pages: 2 },
    });
  };

  try {
    const { uploadStudyDocument } = await import("../src/services/api.js?reader-upload-test");
    const file = new Blob(["%PDF-1.7"], { type: "application/pdf" });
    const result = await uploadStudyDocument(file);
    const upload = requests.find(({ url }) => url === "/api/study-reader/documents");

    assert.equal(result.document.id, "document-id");
    assert.equal(upload.options.method, "POST");
    assert.equal(upload.options.credentials, "include");
    assert.equal(upload.options.headers.get("X-CSRF-Token"), "reader-token");
    assert.equal(upload.options.headers.has("Content-Type"), false);
    assert.equal(upload.options.body.get("file").type, "application/pdf");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("study PDF retrieval returns an ArrayBuffer with the session cookie", async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, credentials: options.credentials });
    return new Response(pdfBytes, {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    });
  };

  try {
    const { getStudyDocumentFile } = await import(
      "../src/services/api.js?reader-file-test"
    );
    const result = await getStudyDocumentFile("document id");

    assert.ok(result instanceof ArrayBuffer);
    assert.deepEqual([...new Uint8Array(result)], [...pdfBytes]);
    assert.deepEqual(requests, [
      {
        url: "/api/study-reader/documents/document%20id/file",
        credentials: "include",
      },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("study PDF retrieval preserves authentication errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    jsonResponse({ error: "Authentication is required." }, 401);

  try {
    const { getStudyDocumentFile } = await import(
      "../src/services/api.js?reader-file-auth-test"
    );
    await assert.rejects(getStudyDocumentFile("private-document"), {
      message: "Authentication is required.",
      status: 401,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
