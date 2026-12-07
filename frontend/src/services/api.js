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
export const createTask = (title) =>
  request("/tasks", { method: "POST", body: JSON.stringify({ title }) });
export const getMoods = () => request("/moods");
export const createMood = (mood, note = "") =>
  request("/moods", { method: "POST", body: JSON.stringify({ mood, note }) });
