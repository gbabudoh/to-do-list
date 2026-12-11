/**
 * Lightweight task editor modal.
 *
 * openTaskEditor(task, onSave) renders an overlay form pre-filled with the
 * task's current values and invokes onSave(patch) when saved.
 */

import { TASK_STATUSES } from '../state.js';

export function openTaskEditor(task, onSave) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <h3 class="modal-title">Edit task</h3>
      <div class="form-grid">
        <div class="form-field full">
          <label>Title</label>
          <input type="text" id="mTitle" />
        </div>
        <div class="form-field">
          <label>Status</label>
          <select id="mStatus">
            <option value="todo">To Do</option>
            <option value="in-progress">In Progress</option>
            <option value="review">Review</option>
            <option value="done">Done</option>
          </select>
        </div>
        <div class="form-field">
          <label>Priority</label>
          <select id="mPriority">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div class="form-field">
          <label>Due date</label>
          <input type="date" id="mDue" />
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn-ghost" id="mCancel">Cancel</button>
        <button class="btn-primary" id="mSave">Save</button>
      </div>
    </div>`;

  document.body.appendChild(overlay);

  const $title = overlay.querySelector('#mTitle');
  const $status = overlay.querySelector('#mStatus');
  const $priority = overlay.querySelector('#mPriority');
  const $due = overlay.querySelector('#mDue');

  $title.value = task.title || '';
  $status.value = TASK_STATUSES.includes(task.status) ? task.status : 'todo';
  $priority.value = task.priority || 'medium';
  $due.value = task.dueDate || '';

  const close = () => overlay.remove();
  const save = () => {
    const title = $title.value.trim();
    if (!title) {
      $title.focus();
      return;
    }
    close();
    onSave({
      title,
      status: $status.value,
      priority: $priority.value,
      dueDate: $due.value || null,
    });
  };

  overlay.querySelector('#mCancel').addEventListener('click', close);
  overlay.querySelector('#mSave').addEventListener('click', save);
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') save();
  });
  $title.focus();
  $title.select();
}
