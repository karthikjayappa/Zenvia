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
  if (options.body && !headers.has("Content-Type")) {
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
export const sendChatbotMessage = (conversationId, message) =>
  request("/chatbot/message", {
    method: "POST",
    body: JSON.stringify({ conversation_id: conversationId, message }),
  });
export const clearChatbotHistory = (conversationId) =>
  request(
    `/chatbot/history?conversation_id=${encodeURIComponent(conversationId)}`,
    { method: "DELETE" },
  );
