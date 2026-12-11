/**
 * Gantt-style timeline view.
 *
 * Renders every dated project as a horizontal bar from start to due date,
 * with a live progress fill, weekend shading and a today marker.
 */

import { store } from '../state.js';
import { fmtDate, todayISO, addDays, dateDiffDays, isWeekend, projectProgress, escapeHtml } from '../utils.js';

const DAY_WIDTH = 46;
const LABEL_WIDTH = 160;

export function renderTimeline() {
  const $content = document.getElementById('content');

  if (!store.projects.length) {
    $content.innerHTML = `
      <div class="empty-state">
        <div class="big-icon">🗓️</div>
        <h3>No projects to show</h3>
        <p>Create a project with start and due dates to see it on the timeline.</p>
      </div>`;
    return;
  }

  const dated = store.projects.filter((p) => p.startDate && p.dueDate);
  if (!dated.length) {
    $content.innerHTML = `
      <div class="empty-state">
        <div class="big-icon">🗓️</div>
        <h3>Set project dates</h3>
        <p>Add start and due dates to your projects to visualize them on the timeline.</p>
      </div>`;
    return;
  }

  let minDate = dated.reduce((m, p) => (p.startDate < m ? p.startDate : m), dated[0].startDate);
  let maxDate = dated.reduce((m, p) => (p.dueDate > m ? p.dueDate : m), dated[0].dueDate);
  minDate = addDays(minDate, -2).toISOString().slice(0, 10);
  maxDate = addDays(maxDate, 3).toISOString().slice(0, 10);

  const totalDays = dateDiffDays(minDate, maxDate) + 1;

  let daysHtml = `<div class="timeline-days-row" style="margin-left:${LABEL_WIDTH}px">`;
  for (let i = 0; i < totalDays; i++) {
    const d = addDays(minDate, i).toISOString().slice(0, 10);
    const we = isWeekend(d) ? ' weekend' : '';
    const td = d === todayISO() ? ' today' : '';
    daysHtml += `<div class="timeline-day${we}${td}">${fmtDate(d)}</div>`;
  }
  daysHtml += '</div>';

  let rowsHtml = '';
  dated.forEach((p) => {
    const startOffset = dateDiffDays(minDate, p.startDate);
    const length = Math.max(1, dateDiffDays(p.startDate, p.dueDate) + 1);
    const left = LABEL_WIDTH + startOffset * DAY_WIDTH;
    const width = length * DAY_WIDTH;
    const progress = projectProgress(p);

    rowsHtml += `
      <div class="timeline-row">
        <span class="timeline-row-label">${escapeHtml(p.name)}</span>
        <div class="timeline-bar status-${p.status}"
             style="left:${left}px;width:${width}px"
             title="${escapeHtml(p.name)}: ${fmtDate(p.startDate)} → ${fmtDate(p.dueDate)} (${progress}%)">
          <div class="bar-progress" style="width:${progress}%"></div>
          <span style="position:relative;z-index:1">${escapeHtml(p.name)} · ${progress}%</span>
        </div>
      </div>`;
  });

  const todayOffset = dateDiffDays(minDate, todayISO());
  const todayHtml = (todayOffset >= 0 && todayOffset < totalDays)
    ? `<div class="timeline-today-line" style="left:${LABEL_WIDTH + todayOffset * DAY_WIDTH + DAY_WIDTH / 2}px"></div>`
    : '';

  $content.innerHTML = `
    <div class="timeline-wrap">
      <div class="timeline-header-row">
        <h2>Project Timeline</h2>
        <div class="timeline-legend">
          <span class="legend-item"><span class="legend-dot" style="background:var(--accent)"></span>Active</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--orange)"></span>On hold</span>
          <span class="legend-item"><span class="legend-dot" style="background:var(--green)"></span>Completed</span>
        </div>
      </div>
      <div class="timeline-scroll">
        <div class="timeline-grid" style="width:${LABEL_WIDTH + totalDays * DAY_WIDTH}px">
          ${daysHtml}
          <div style="position:relative">${todayHtml}${rowsHtml}</div>
        </div>
      </div>
    </div>`;
}
