/**
 * List / project-detail view.
 *
 * Project metadata form plus a dense, sortable task list. Kept from the
 * previous UI; field edits persist immediately, tasks support toggle and
 * delete, and rows carry a status chip alongside priority and due date.
 */

import { store, currentProject, TASK_STATUSES } from '../state.js';
import { fmtDate, todayISO, projectProgress, isTaskDone, sortByStatusAndOrder, escapeHtml } from '../utils.js';
import { api } from '../api.js';

export function renderList(ctx) {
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

  $content.innerHTML = `
    <div class="project-detail">
      <div class="detail-header">
        <input class="project-title" id="pName" value="${escapeHtml(p.name)}" placeholder="Project name" />
        <button class="delete-btn" id="deleteProject">Delete project</button>
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label>Status</label>
          <select id="pStatus">
            <option value="active">Active</option>
            <option value="on-hold">On hold</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <div class="form-field">
          <label>Priority</label>
          <select id="pPriority">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div class="form-field">
          <label>Start date</label>
          <input type="date" id="pStart" />
        </div>
        <div class="form-field">
          <label>Due date</label>
          <input type="date" id="pDue" />
        </div>
        <div class="form-field full">
          <label>Description</label>
          <textarea id="pDesc" placeholder="What's this project about?"></textarea>
        </div>
      </div>

      <div class="progress-bar-wrap">
        <div class="progress-label">
          <span>Progress</span>
          <span>${progress}% (${p.tasks.filter((t) => isTaskDone(t)).length}/${p.tasks.length})</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${progress}%"></div>
        </div>
      </div>

      <div class="tasks-section">
        <h3>Tasks <span class="task-count">${p.tasks.length}</span></h3>
        <div class="task-form">
          <input type="text" id="newTask" placeholder="Add a task…" />
          <select id="newTaskPrio">
            <option value="low">Low</option>
            <option value="medium" selected>Medium</option>
            <option value="high">High</option>
          </select>
          <input type="date" id="newTaskDue" />
          <button class="add-task-btn" id="addTask">Add</button>
        </div>
        <ul class="task-list" id="taskList"></ul>
      </div>
    </div>`;

  document.getElementById('pStatus').value = p.status;
  document.getElementById('pPriority').value = p.priority || 'medium';
  document.getElementById('pStart').value = p.startDate || '';
  document.getElementById('pDue').value = p.dueDate || '';
  document.getElementById('pDesc').value = p.description || '';

  bindField(ctx, 'pName', 'name');
  bindField(ctx, 'pStatus', 'status');
  bindField(ctx, 'pPriority', 'priority');
  bindField(ctx, 'pStart', 'startDate');
  bindField(ctx, 'pDue', 'dueDate');
  bindField(ctx, 'pDesc', 'description');

  document.getElementById('deleteProject').addEventListener('click', () =>
    ctx.onProjectDeleted(p.id));

  document.getElementById('addTask').addEventListener('click', () => submitNewTask(ctx));
  document.getElementById('newTask').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitNewTask(ctx);
  });

  renderTaskRows(ctx, p);
}

function bindField(ctx, elId, field) {
  const el = document.getElementById(elId);
  el.addEventListener('change', () => ctx.onProjectFieldChanged(field, el.value));
}

function submitNewTask(ctx) {
  const $title = document.getElementById('newTask');
  const title = $title.value.trim();
  if (!title) return;

  ctx.onTaskAdded(
    currentProject().id,
    title,
    'todo',
    document.getElementById('newTaskPrio').value,
    document.getElementById('newTaskDue').value || null
  );
}

function renderTaskRows(ctx, p) {
  const $list = document.getElementById('taskList');
  if (!$list) return;
  $list.innerHTML = '';

  sortByStatusAndOrder(p.tasks).forEach((t) => {
    const li = document.createElement('li');
    li.className = 'task-item' + (isTaskDone(t) ? ' done' : '');

    const check = document.createElement('div');
    check.className = 'task-check' + (isTaskDone(t) ? ' checked' : '');
    check.textContent = '✓';
    check.addEventListener('click', () =>
      ctx.onTaskToggled(p.id, t.id, !isTaskDone(t)));

    const text = document.createElement('span');
    text.className = 'task-text';
    text.textContent = t.title;

    const badges = document.createElement('div');
    badges.className = 'task-badges';

    const status = TASK_STATUSES.includes(t.status) ? t.status : 'todo';
    const chip = document.createElement('span');
    chip.className = 'status-chip status-' + status;
    chip.textContent = status === 'in-progress' ? 'in progress' : status;
    badges.appendChild(chip);

    if (t.priority && t.priority !== 'medium') {
      const b = document.createElement('span');
      b.className = 'badge ' + t.priority;
      b.textContent = t.priority;
      badges.appendChild(b);
    }

    if (t.dueDate) {
      const d = document.createElement('span');
      d.className = 'task-date';
      if (!isTaskDone(t) && t.dueDate < todayISO()) d.classList.add('overdue');
      d.textContent = fmtDate(t.dueDate);
      badges.appendChild(d);
    }

    const remove = document.createElement('button');
    remove.className = 'task-remove';
    remove.innerHTML = '&times;';
    remove.title = 'Remove task';
    remove.addEventListener('click', () => ctx.onTaskDeleted(p.id, t.id));

    li.append(check, text, badges, remove);
    $list.appendChild(li);
  });

  if (!p.tasks.length) {
    const li = document.createElement('li');
    li.style.cssText = 'padding:10px 12px;text-align:center;color:var(--text-dim)';
    li.textContent = 'No tasks yet. Add one above.';
    $list.appendChild(li);
  }
}
