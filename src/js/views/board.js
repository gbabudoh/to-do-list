/**
 * Kanban board view.
 *
 * Four columns (To Do / In Progress / Review / Done) rendered from the
 * selected project's tasks. Supports drag-and-drop between and within
 * columns (persisted through sort_order), quick add per column, checkbox,
 * inline edit modal and delete on each card.
 */

import { store, currentProject, TASK_STATUSES } from '../state.js';
import { fmtDate, todayISO, projectProgress, isTaskDone, escapeHtml } from '../utils.js';
import { openTaskEditor } from '../components/modal.js';

const COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'in-progress', title: 'In Progress' },
  { id: 'review', title: 'Review' },
  { id: 'done', title: 'Done' },
];

/* ------------------------------ Drag state -------------------------------- */

let dragTaskId = null;
let dragFromStatus = null;

function placeholder() {
  const el = document.createElement('div');
  el.className = 'drop-placeholder';
  return el;
}

function positionPlaceholder($columnBody, clientY) {
  const ph = $columnBody.querySelector('.drop-placeholder')
    || $columnBody.appendChild(placeholder());

  const cards = [...$columnBody.querySelectorAll('.board-card:not(.dragging)')];
  const next = cards.find((c) => {
    const r = c.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });

  if (next) $columnBody.insertBefore(ph, next);
  else $columnBody.appendChild(ph);
}

function clearPlaceholders(root = document) {
  root.querySelectorAll('.drop-placeholder').forEach((el) => el.remove());
}

/* ------------------------------ Rendering --------------------------------- */

export function renderBoard(ctx) {
  const $content = document.getElementById('content');
  const p = currentProject();

  if (!p) {
    $content.innerHTML = `
      <div class="empty-state">
        <div class="big-icon">📋</div>
        <h3>No project selected</h3>
        <p>Pick a project from the sidebar, or create a new one with the + button.</p>
      </div>`;
    return;
  }

  const progress = projectProgress(p);
  const doneCount = p.tasks.filter((t) => isTaskDone(t)).length;

  $content.innerHTML = `
    <div class="board-wrap">
      <div class="board-toolbar">
        <div class="board-heading">
          <h2 class="board-project-name">${escapeHtml(p.name)}</h2>
          <span class="board-subtitle">
            ${p.tasks.length} task${p.tasks.length === 1 ? '' : 's'}
            · ${doneCount} done · ${progress}% complete
          </span>
        </div>
        <div class="board-progress">
          <div class="progress-track"><div class="progress-fill" style="width:${progress}%"></div></div>
        </div>
      </div>
      <div class="board-columns" id="boardColumns"></div>
    </div>`;

  const $columns = document.getElementById('boardColumns');

  COLUMNS.forEach((col) => {
    const tasks = p.tasks
      .filter((t) => (TASK_STATUSES.includes(t.status) ? t.status : 'todo') === col.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const $col = document.createElement('section');
    $col.className = 'board-column';
    $col.dataset.status = col.id;

    $col.innerHTML = `
      <header class="board-column-header">
        <span class="board-column-title">${col.title}</span>
        <span class="board-column-count">${tasks.length}</span>
      </header>
      <div class="board-column-body" data-status="${col.id}"></div>
      <div class="board-add">
        <input type="text" placeholder="Add a card…" data-status="${col.id}" />
      </div>`;

    const $body = $col.querySelector('.board-column-body');

    tasks.forEach((t) => $body.appendChild(buildCard(t, ctx)));

    if (!tasks.length) {
      const empty = document.createElement('div');
      empty.className = 'board-column-empty';
      empty.textContent = 'No cards';
      $body.appendChild(empty);
    }

    attachColumnDnD($body, col.id, ctx);
    attachQuickAdd($col.querySelector('.board-add input'), p.id, col.id, ctx);

    $columns.appendChild($col);
  });
}

function buildCard(t, ctx) {
  const card = document.createElement('article');
  card.className = 'board-card' + (isTaskDone(t) ? ' done' : '');
  card.draggable = true;
  card.dataset.id = t.id;
  card.dataset.sortOrder = String(t.sortOrder ?? 0);

  const done = isTaskDone(t);

  card.innerHTML = `
    <div class="card-top">
      <div class="task-check${done ? ' checked' : ''}" data-action="toggle" title="Toggle done">✓</div>
      <span class="card-title">${escapeHtml(t.title)}</span>
      <div class="card-actions">
        <button class="card-btn" data-action="edit" title="Edit">✎</button>
        <button class="card-btn danger" data-action="delete" title="Remove">×</button>
      </div>
    </div>
    <div class="card-badges">
      <span class="badge ${t.priority || 'medium'}">${t.priority || 'medium'}</span>
      ${t.dueDate ? `<span class="task-date${!done && t.dueDate < todayISO() ? ' overdue' : ''}">${fmtDate(t.dueDate)}</span>` : ''}
    </div>`;

  card.querySelector('[data-action="toggle"]').addEventListener('click', () =>
    ctx.onTaskToggled(t.projectId, t.id, !done));
  card.querySelector('[data-action="edit"]').addEventListener('click', () =>
    openTaskEditor(t, (patch) => ctx.onTaskEdited(t, patch)));
  card.querySelector('[data-action="delete"]').addEventListener('click', () =>
    ctx.onTaskDeleted(t.projectId, t.id));

  card.addEventListener('dblclick', () =>
    openTaskEditor(t, (patch) => ctx.onTaskEdited(t, patch)));

  card.addEventListener('dragstart', (e) => {
    dragTaskId = t.id;
    dragFromStatus = t.status || 'todo';
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', t.id); } catch { /* older hosts */ }
  });

  card.addEventListener('dragend', () => {
    card.classList.remove('dragging');
    clearPlaceholders();
    dragTaskId = null;
    dragFromStatus = null;
  });

  return card;
}

/* ------------------------------ Interactions ------------------------------ */

function attachColumnDnD($body, status, ctx) {
  $body.addEventListener('dragover', (e) => {
    if (!dragTaskId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    positionPlaceholder($body, e.clientY);
  });

  $body.addEventListener('drop', async (e) => {
    e.preventDefault();
    const taskId = dragTaskId;
    const ph = $body.querySelector('.drop-placeholder');
    if (!taskId || !ph) return;

    const cards = [...$body.querySelectorAll('.board-card')];
    const prev = ph.previousElementSibling?.classList?.contains('board-card')
      ? ph.previousElementSibling : null;
    const next = ph.nextElementSibling?.classList?.contains('board-card')
      ? ph.nextElementSibling : null;

    const prevOrder = prev ? parseFloat(prev.dataset.sortOrder) : null;
    const nextOrder = next ? parseFloat(next.dataset.sortOrder) : null;

    let sortOrder;
    if (prevOrder !== null && nextOrder !== null) sortOrder = (prevOrder + nextOrder) / 2;
    else if (prevOrder !== null) sortOrder = prevOrder + 1;
    else if (nextOrder !== null) sortOrder = nextOrder - 1;
    else {
      const max = cards.reduce((m, c) => Math.max(m, parseFloat(c.dataset.sortOrder) || 0), 0);
      sortOrder = max + 1;
    }

    ph.remove();
    clearPlaceholders();

    const moved = status !== dragFromStatus;
    dragTaskId = null;
    dragFromStatus = null;

    await ctx.onTaskMoved(taskId, status, sortOrder, moved);
  });
}

function attachQuickAdd($input, projectId, status, ctx) {
  $input.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    const title = $input.value.trim();
    if (!title) return;

    await ctx.onTaskAdded(projectId, title, status);
    const $fresh = document.querySelector(`.board-add input[data-status="${status}"]`);
    if ($fresh) $fresh.focus();
  });
}
