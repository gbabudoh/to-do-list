/** Sidebar project list. Renders from the store; selection is delegated. */

import { store } from '../state.js';
import { isTaskDone } from '../utils.js';

export function renderSidebar({ onSelectProject }) {
  const $list = document.getElementById('projectList');
  $list.innerHTML = '';

  if (!store.projects.length) {
    const li = document.createElement('li');
    li.className = 'project-meta';
    li.style.padding = '10px 12px';
    li.textContent = 'No projects yet. Click + to add one.';
    $list.appendChild(li);
    return;
  }

  store.projects.forEach((p) => {
    const li = document.createElement('li');
    li.className = 'project-item' + (p.id === store.selectedId ? ' active' : '');
    li.dataset.id = p.id;

    const dot = document.createElement('span');
    dot.className = 'project-dot status-' + p.status;

    const name = document.createElement('span');
    name.className = 'project-name';
    name.textContent = p.name || 'Untitled';

    const meta = document.createElement('span');
    meta.className = 'project-meta';
    meta.textContent = p.tasks.length
      ? `${p.tasks.filter((t) => isTaskDone(t)).length}/${p.tasks.length}`
      : '—';

    li.append(dot, name, meta);
    li.addEventListener('click', () => onSelectProject(p.id));
    $list.appendChild(li);
  });
}
