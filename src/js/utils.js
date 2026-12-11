/** Shared pure helpers for the renderer. */

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function dateDiffDays(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

export function isWeekend(date) {
  const day = new Date(date).getDay();
  return day === 0 || day === 6;
}

export function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

export function isTaskDone(t) {
  return t.done || t.status === 'done';
}

export function projectProgress(p) {
  if (!p.tasks.length) return 0;
  const done = p.tasks.filter((t) => isTaskDone(t)).length;
  return Math.round((done / p.tasks.length) * 100);
}

export function sortByStatusAndOrder(tasks) {
  return [...tasks].sort((a, b) => {
    const doneDiff = (isTaskDone(b) ? 1 : 0) - (isTaskDone(a) ? 1 : 0);
    if (doneDiff !== 0) return doneDiff;
    if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return 0;
  });
}
