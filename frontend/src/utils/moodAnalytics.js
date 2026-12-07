export const MOOD_OPTIONS = [
  { value: "Great", emoji: "🌟", color: "#54866a" },
  { value: "Good", emoji: "🙂", color: "#78a386" },
  { value: "Okay", emoji: "😐", color: "#86aeb0" },
  { value: "Low", emoji: "🌧️", color: "#8497b0" },
  { value: "Stressed", emoji: "🌿", color: "#c89b5b" },
];

const MOOD_BY_VALUE = new Map(
  MOOD_OPTIONS.map((option) => [option.value, option]),
);

export function parseMoodTimestamp(timestamp) {
  if (typeof timestamp !== "string") return null;
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp);
  const date = new Date(hasTimezone ? timestamp : `${timestamp}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatMoodTimestamp(timestamp) {
  const date = parseMoodTimestamp(timestamp);
  if (!date) return "Date unavailable";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getMoodOption(mood) {
  return MOOD_BY_VALUE.get(mood) || { value: mood, emoji: "•", color: "#718078" };
}

export function buildMoodAnalytics(entries, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - 6 + index);
    return {
      date: getLocalDateKey(date),
      weekday: date.toLocaleDateString(undefined, { weekday: "short" }),
      dayNumber: date.getDate(),
      month: date.toLocaleDateString(undefined, { month: "short" }),
      entries: [],
    };
  });
  const dayByKey = new Map(days.map((day) => [day.date, day]));
  const distribution = Object.fromEntries(
    MOOD_OPTIONS.map(({ value }) => [value, 0]),
  );
  const recentEntries = entries
    .map((entry, index) => ({
      ...entry,
      parsedDate: parseMoodTimestamp(entry.created_at),
      order: Number(entry.id) || index,
    }))
    .sort(
      (left, right) =>
        (right.parsedDate?.getTime() || 0) -
          (left.parsedDate?.getTime() || 0) ||
        right.order - left.order,
    );

  let checkinCount = 0;
  for (const entry of recentEntries) {
    if (!entry.parsedDate) continue;
    const day = dayByKey.get(getLocalDateKey(entry.parsedDate));
    if (!day) continue;
    day.entries.push(entry);
    if (Object.hasOwn(distribution, entry.mood)) {
      distribution[entry.mood] += 1;
    }
    checkinCount += 1;
  }

  return { checkinCount, days, distribution, recentEntries };
}

function getLocalDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
