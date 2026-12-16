let csrfToken;
const csrfErrorMessage = "A valid CSRF token is required.";

async function readResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (body.csrf_token) csrfToken = body.csrf_token;
  if (!response.ok) {
    const error = new Error(body.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function getCsrfToken() {
  if (!csrfToken) {
    const response = await fetch("/api/auth/csrf", { credentials: "include" });
    const body = await readResponse(response);
    csrfToken = body.csrf_token;
  }
  return csrfToken;
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isMutation = options.method && !["GET", "HEAD", "OPTIONS"].includes(options.method);
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (isMutation) {
    headers.set("X-CSRF-Token", await getCsrfToken());
  }

  const send = () =>
    fetch(`/api${path}`, {
      credentials: "include",
      ...options,
      headers,
    });
  let response = await send();
  if (isMutation && response.status === 400) {
    const body = await response.clone().json().catch(() => ({}));
    if (body.error === csrfErrorMessage) {
      csrfToken = undefined;
      headers.set("X-CSRF-Token", await getCsrfToken());
      response = await send();
    }
  }
  return readResponse(response);
}

export const getCurrentUser = () => request("/auth/me");
export const getDashboard = () => {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return request("/dashboard", { headers: { "X-Timezone": timezone } });
};
export const getProgress = (period = "7d") => {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return request(
    `/progress?period=${encodeURIComponent(period)}`,
    { headers: { "X-Timezone": timezone } },
  );
};
export const login = (email, password) =>
  request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
export const register = (name, email, password) =>
  request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
export const logout = () => request("/auth/logout", { method: "POST" });
export const getAccessibilityPreferences = () =>
  request("/accessibility/preferences");
export const updateAccessibilityPreferences = (preferences) =>
  request("/accessibility/preferences", {
    method: "PATCH",
    body: JSON.stringify(preferences),
  });

export const getStudyReaderConfig = () => request("/study-reader/config");
export const getStudyDocuments = () => request("/study-reader/documents");
export const uploadStudyDocument = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return request("/study-reader/documents", {
    method: "POST",
    body: formData,
  });
};
export const getStudyDocumentFile = async (documentId) => {
  const response = await fetch(
    `/api/study-reader/documents/${encodeURIComponent(documentId)}/file`,
    { credentials: "include" },
  );
  if (!response.ok) return readResponse(response);
  return response.arrayBuffer();
};
export const deleteStudyDocument = (documentId) =>
  request(`/study-reader/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
export const getStudyReaderProgress = (documentId) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/progress`,
  );
export const saveStudyReaderProgress = (documentId, currentPage) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/progress`,
    {
      method: "PUT",
      body: JSON.stringify({ current_page: currentPage }),
    },
  );
export const getStudyReaderAnnotations = (documentId) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/annotations`,
  );
export const createStudyReaderAnnotation = (documentId, annotation) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/annotations`,
    { method: "POST", body: JSON.stringify(annotation) },
  );
export const deleteStudyReaderAnnotation = (documentId, annotationId) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/annotations/${annotationId}`,
    { method: "DELETE" },
  );
export const getStudyReaderBookmarks = (documentId) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/bookmarks`,
  );
export const createStudyReaderBookmark = (documentId, pageNumber) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/bookmarks`,
    {
      method: "POST",
      body: JSON.stringify({ page_number: pageNumber }),
    },
  );
export const deleteStudyReaderBookmark = (documentId, bookmarkId) =>
  request(
    `/study-reader/documents/${encodeURIComponent(documentId)}/bookmarks/${bookmarkId}`,
    { method: "DELETE" },
  );
export const simplifyStudyText = (text) =>
  request("/study-reader/simplify", {
    method: "POST",
    body: JSON.stringify({ text }),
  });

export const getTasks = () => request("/tasks");
export const getTask = (taskId) => request(`/tasks/${taskId}`);
export const createTask = (
  title,
  { description = "", dueDate = null, priority = "medium" } = {},
) =>
  request("/tasks", {
    method: "POST",
    body: JSON.stringify({ title, description, due_date: dueDate, priority }),
  });
export const updateTask = (taskId, task) =>
  request(`/tasks/${taskId}`, {
    method: "PUT",
    body: JSON.stringify(task),
  });
export const deleteTask = (taskId) =>
  request(`/tasks/${taskId}`, { method: "DELETE" });
export const updateTaskCompletion = (taskId, completed) =>
  request(`/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
export const getActiveFocusSession = () => request("/focus/active");
export const getFocusHistory = (limit = 10) =>
  request(`/focus/history?limit=${limit}`);
export const getFocusSummary = () => {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return request("/focus/summary", { headers: { "X-Timezone": timezone } });
};
export const startFocusSession = (sessionType) =>
  request("/focus/start", {
    method: "POST",
    body: JSON.stringify({ session_type: sessionType }),
  });
export const pauseFocusSession = (sessionId) =>
  request(`/focus/sessions/${sessionId}/pause`, { method: "POST" });
export const resumeFocusSession = (sessionId) =>
  request(`/focus/sessions/${sessionId}/resume`, { method: "POST" });
export const completeFocusSession = (sessionId) =>
  request(`/focus/sessions/${sessionId}/complete`, { method: "POST" });
export const cancelFocusSession = (sessionId) =>
  request(`/focus/sessions/${sessionId}/cancel`, { method: "POST" });
export const getMoods = () => request("/moods");
export const createMood = (mood, note = "") =>
  request("/moods", { method: "POST", body: JSON.stringify({ mood, note }) });
export const getChatbotHistory = (conversationId) =>
  request(`/chatbot/history?conversation_id=${encodeURIComponent(conversationId)}`);
export async function sendChatbotMessage(
  conversationId,
  message,
  { signal, onToken = () => {} } = {},
) {
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.set("X-CSRF-Token", await getCsrfToken());
  const send = () =>
    fetch("/api/chatbot/message", {
      method: "POST",
      credentials: "include",
      headers,
      signal,
      body: JSON.stringify({
        conversation_id: conversationId,
        message,
        stream: true,
      }),
    });

  let response = await send();
  if (response.status === 400) {
    const body = await response.clone().json().catch(() => ({}));
    if (body.error === csrfErrorMessage) {
      csrfToken = undefined;
      headers.set("X-CSRF-Token", await getCsrfToken());
      response = await send();
    }
  }
  if (!response.ok) return readResponse(response);
  if (!response.body) {
    throw new Error("The assistant returned an empty streaming response.");
  }
  return readChatbotStream(response.body, onToken);
}

async function readChatbotStream(body, onToken) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let dataLines = [];
  let completion;

  function dispatchEvent() {
    if (!dataLines.length) {
      eventName = "message";
      return;
    }
    const data = JSON.parse(dataLines.join("\n"));
    if (eventName === "token") {
      onToken(data.content);
    } else if (eventName === "complete") {
      completion = data;
    } else if (eventName === "error") {
      const error = new Error(data.error || "The assistant could not respond.");
      error.status = data.status;
      throw error;
    }
    eventName = "message";
    dataLines = [];
  }

  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done }).replace(/\r\n/g, "\n");
    let separator = buffer.indexOf("\n\n");
    while (separator !== -1) {
      const eventBlock = buffer.slice(0, separator);
      buffer = buffer.slice(separator + 2);
      for (const line of eventBlock.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      dispatchEvent();
      separator = buffer.indexOf("\n\n");
    }
    if (done) break;
  }

  if (buffer.trim()) {
    for (const line of buffer.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    dispatchEvent();
  }
  if (!completion) {
    throw new Error("The assistant stream ended before the response completed.");
  }
  return completion;
}
export const clearChatbotHistory = (conversationId) =>
  request(
    `/chatbot/history?conversation_id=${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
