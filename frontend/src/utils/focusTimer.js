export const FOCUS_MODES = [
  { type: "focus", label: "Focus", durationMinutes: 25 },
  { type: "short_break", label: "Short break", durationMinutes: 5 },
  { type: "long_break", label: "Long break", durationMinutes: 15 },
];

export function getFocusRemainingSeconds(session, now = Date.now()) {
  if (!session) return 0;
  if (session.status === "paused") {
    return Math.max(0, session.remaining_seconds || 0);
  }
  if (session.status !== "running" || !session.ends_at) return 0;

  const endTime = Date.parse(session.ends_at);
  if (!Number.isFinite(endTime)) return 0;

  const serverTime = Date.parse(session.server_now);
  const clientAnchor = session.client_received_at;
  const currentServerTime = Number.isFinite(serverTime) && Number.isFinite(clientAnchor)
    ? serverTime + now - clientAnchor
    : now;
  return Math.max(0, Math.ceil((endTime - currentServerTime) / 1000));
}

export function formatCountdown(totalSeconds) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}
