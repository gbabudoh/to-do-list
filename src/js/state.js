/**
 * Central renderer state.
 *
 * The store is the single source of truth for the UI; every mutation goes
 * through app.js action handlers that persist first, then update the store,
 * then re-render. Views are pure functions of the store.
 */

export const TASK_STATUSES = ['todo', 'in-progress', 'review', 'done'];

export const store = {
  projects: [],     // full project + tasks mirror of the DB
  selectedId: null, // currently open project id
  view: 'board',    // 'board' | 'list' | 'timeline'
};

export function currentProject() {
  return store.projects.find((p) => p.id === store.selectedId) || null;
}

export function findTask(projectId, taskId) {
  const p = store.projects.find((x) => x.id === projectId);
  return p ? p.tasks.find((t) => t.id === taskId) : null;
}
