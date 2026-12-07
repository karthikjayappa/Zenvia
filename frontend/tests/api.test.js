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
