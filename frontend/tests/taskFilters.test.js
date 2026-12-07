import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAndSortTasks, getTaskStatus } from "../src/utils/taskFilters.js";

const tasks = [
  {
    id: 1,
    title: "Read biology chapter",
    description: "Ecology notes",
    due_date: "2026-12-10",
    priority: "medium",
    completed: false,
    created_at: "2026-12-01T10:00:00",
  },
  {
    id: 2,
    title: "Submit chemistry lab",
    due_date: null,
    priority: "high",
    completed: true,
    created_at: "2026-12-03T10:00:00",
  },
  {
    id: 3,
    title: "Review biology notes",
    due_date: "2026-12-08",
    priority: "high",
    completed: null,
    created_at: "2026-12-02T10:00:00",
  },
];

test("searches task titles without matching description text", () => {
  assert.deepEqual(
    filterAndSortTasks(tasks, { search: "  BIOLOGY " }).map(({ id }) => id),
    [3, 1],
  );
  assert.deepEqual(filterAndSortTasks(tasks, { search: "ecology" }), []);
});

test("combines status and priority filters, including legacy untracked tasks", () => {
  assert.deepEqual(
    filterAndSortTasks(tasks, { status: "untracked", priority: "high" })
      .map(({ id }) => id),
    [3],
  );
  assert.equal(getTaskStatus(tasks[1]), "completed");
  assert.equal(getTaskStatus(tasks[0]), "pending");
});

test("sorts by due date with missing deadlines last and by creation date", () => {
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "dueDateAsc" }).map(({ id }) => id),
    [3, 1, 2],
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "dueDateDesc" }).map(({ id }) => id),
    [1, 3, 2],
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "createdAtAsc" }).map(({ id }) => id),
    [1, 3, 2],
  );
  assert.deepEqual(
    filterAndSortTasks(tasks, { sortBy: "createdAtDesc" }).map(({ id }) => id),
    [2, 3, 1],
  );
});
