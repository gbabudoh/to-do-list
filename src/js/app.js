/**
 * Renderer bootstrap and action layer.
 *
 * Owns the render cycle (sidebar + active view) and every mutation handler.
 * Views stay pure: they render from the store and call back into the ctx
 * object passed to them, so persistence and state updates live in one place.
 */

import { store, currentProject, findTask } from './state.js';
import { api } from './api.js';
import { uid, todayISO, addDays } from './utils.js';
import { renderSidebar } from './components/sidebar.js';
import { renderBoard } from './views/board.js';
import { renderList } from './views/list.js';
import { renderTimeline } from './views/timeline.js';

/* ------------------------------ Render cycle ------------------------------ */

function render() {
  renderSidebar({ onSelectProject: selectProject });
  if (store.view === 'board') renderBoard(ctx);
  else if (store.view === 'list') renderList(ctx);
  else renderTimeline();
  renderStats();
}

function renderStats() {
  const active = store.projects.filter((p) => p.status === 'active').length;
  const tasks = store.projects.reduce((n, p) => n + p.tasks.length, 0);
  const done = store.projects.reduce((n, p) => n + p.tasks.filter((t) => t.done).length, 0);
  document.getElementById('statActive').textContent = `${active} active`;
  document.getElementById('statTasks').textContent = `${done}/${tasks} tasks done`;
}

function setActiveViewBtn(view) {
  document.querySelectorAll('.view-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.view === view));
}

function selectProject(id) {
  store.selectedId = id;
  render();
}

/* ------------------------------ Actions ----------------------------------- */

const ctx = {
  rerender: render,

  /* Projects */

  async onProjectFieldChanged(field, value) {
    const p = currentProject();
    if (!p) return;
    p[field] = value;
    await api.updateProject(p);
    render();
  },

  async onProjectDeleted(id) {
    if (!confirm('Delete this project and all its tasks?')) return;
    await api.deleteProject(id);
    store.projects = store.projects.filter((x) => x.id !== id);
    if (store.selectedId === id) store.selectedId = null;
    render();
  },

  /* Tasks */

  async onTaskAdded(projectId, title, status, priority = 'medium', dueDate = null) {
    const p = store.projects.find((x) => x.id === projectId);
    if (!p) return;
    const task = {
      id: uid(),
      projectId,
      title,
      done: status === 'done',
      status,
      sortOrder: (Math.max(0, ...p.tasks.map((t) => t.sortOrder ?? 0))) + 1,
      priority,
      dueDate,
      createdAt: new Date().toISOString(),
    };
    await api.createTask(task);
    p.tasks.push(task);
    render();
  },

  async onTaskToggled(projectId, taskId, done) {
    const t = findTask(projectId, taskId);
    if (!t) return;
    t.done = done;
    t.status = done ? 'done' : (t.status === 'done' ? 'todo' : t.status);
    await api.toggleTask(taskId, done);
    render();
  },

  async onTaskEdited(task, patch) {
    Object.assign(task, patch);
    task.done = patch.status === 'done';
    await api.updateTask({ id: task.id, ...patch });
    render();
  },

  async onTaskMoved(taskId, status, sortOrder, statusChanged) {
    const project = store.projects.find((p) => p.tasks.some((t) => t.id === taskId));
    const task = project && project.tasks.find((t) => t.id === taskId);
    if (!task) return;

    // Persist first — a failed move leaves the UI untouched.
    try {
      await api.moveTask({ id: taskId, status, sortOrder });
    } catch (err) {
      console.error('moveTask failed', err);
      render();
      return;
    }

    task.status = status;
    task.sortOrder = sortOrder;
    task.done = status === 'done';
    render();
  },

  async onTaskDeleted(projectId, taskId) {
    await api.deleteTask(taskId);
    const p = store.projects.find((x) => x.id === projectId);
    if (p) p.tasks = p.tasks.filter((x) => x.id !== taskId);
    render();
  },
};

async function newProject() {
  const p = {
    id: uid(),
    name: 'New Project',
    description: '',
    startDate: todayISO(),
    dueDate: addDays(todayISO(), 14).toISOString().slice(0, 10),
    status: 'active',
    priority: 'medium',
    tasks: [],
    createdAt: new Date().toISOString(),
  };

  await api.createProject(p);

  store.projects.push(p);
  store.selectedId = p.id;
  store.view = 'list';
  setActiveViewBtn('list');
  render();

  setTimeout(() => {
    const el = document.getElementById('pName');
    if (el) { el.focus(); el.select(); }
  }, 50);
}

/* ------------------------------ Wiring ------------------------------------ */

document.getElementById('newProjectBtn').addEventListener('click', newProject);

document.querySelectorAll('.view-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    store.view = btn.dataset.view;
    setActiveViewBtn(store.view);
    render();
  });
});

/* ------------------------------ Bootstrap --------------------------------- */

async function load() {
  store.projects = (await api.getAllProjects()) || [];
  if (store.projects.length && !store.selectedId) {
    store.selectedId = store.projects[0].id;
  }
  render();
  console.log(`[smoke] renderer ready — ${store.projects.length} project(s) loaded`);
}

load();
