export function getTaskStatus(task) {
  if (task.status) return task.status;
  if (task.completed === null || task.completed === undefined) return "untracked";
  return task.completed ? "completed" : "pending";
}

export function filterAndSortTasks(
  tasks,
  { search = "", status = "", priority = "", sortBy = "dueDateAsc" } = {},
) {
  const searchTerm = search.trim().toLocaleLowerCase();
  const filtered = tasks.filter((task) => {
    const matchesTitle = task.title.toLocaleLowerCase().includes(searchTerm);
    const matchesStatus = !status || getTaskStatus(task) === status;
    const taskPriority = task.priority || "unset";
    const matchesPriority = !priority || taskPriority === priority;
    return matchesTitle && matchesStatus && matchesPriority;
  });

  return filtered.sort((left, right) => compareTasks(left, right, sortBy));
}

function compareTasks(left, right, sortBy) {
  if (sortBy === "dueDateDesc" || sortBy === "dueDateAsc") {
    const leftDate = left.due_date || "";
    const rightDate = right.due_date || "";
    if (!leftDate || !rightDate) {
      if (leftDate !== rightDate) return leftDate ? -1 : 1;
    } else {
      const dateOrder = leftDate.localeCompare(rightDate);
      if (dateOrder) return sortBy === "dueDateDesc" ? -dateOrder : dateOrder;
    }
  } else {
    const createdOrder = (left.created_at || "").localeCompare(right.created_at || "");
    if (createdOrder) return sortBy === "createdAtAsc" ? createdOrder : -createdOrder;
  }

  return (right.id || 0) - (left.id || 0);
}
