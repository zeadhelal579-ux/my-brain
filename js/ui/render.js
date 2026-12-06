/**
 * UI Card Renderer: sorts notes, applies search & All Notes filters, protects locked card text,
 * updates sidebar counts, renders section grids, and updates the sync status badge.
 */
import {
    getNotes,
    getSearchQuery,
    getSyncStatus,
    subscribeState
} from '../core/state.js';
import {
    escapeHtml,
    renderCardSnippetHtml,
    getContentMediaCounts,
    extractSearchableText
} from '../core/content-format.js';
import {
    isTaskCategory,
    isUniversityCategory,
    getCategoryLabel
} from '../core/categories.js';
import { saveNote, deleteNoteWithUndo } from '../data/notes-repository.js';
import { promptSecurityPinGatekeeper } from '../security/pin.js';
import { openNoteModal } from './note-modal.js';

let allNotesFilter = { pinnedOnly: false, color: 'all' };

/** Sort notes with pinned items first, then newest timestamp first. */
export function sortNotes(notes) {
    return [...notes].sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return new Date(b.timestamp || 0) - new Date(a.timestamp || 0);
    });
}

/** Check whether a note matches the active search query without leaking locked body text. */
export function noteMatchesSearch(note, query) {
    if (!query) return true;
    const titleMatch = (note.title || '').toLowerCase().includes(query);
    const catMatch = getCategoryLabel(note.category || '').toLowerCase().includes(query);
    if (note.isLocked) {
        return titleMatch || catMatch;
    }
    const bodyMatch = extractSearchableText(note.content || '').toLowerCase().includes(query);
    return titleMatch || catMatch || bodyMatch;
}

/** Build a single note card DOM <li> element with event handlers bound. */
export function buildNoteCardElement(item, { showCategoryBadge = false } = {}) {
    const li = document.createElement('li');
    li.className = 'note-card';
    li.setAttribute('data-id', item.id);

    if (item.cardColor) li.classList.add(`color-${item.cardColor}`);
    if (item.isPinned) li.classList.add('is-pinned-card');
    if (item.isLocked) li.classList.add('card-locked');
    if (item.isCompleted) li.classList.add('task-item-done');

    const timeStr = item.timestamp
        ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : '';

    const categoryBadge = showCategoryBadge
        ? `<span class="note-category-badge">${escapeHtml(getCategoryLabel(item.category))}</span>`
        : '';

    const displayTitle = (!item.title || item.title === item.category)
        ? getCategoryLabel(item.category)
        : item.title;

    const inlineCheckBtn = isTaskCategory(item.category)
        ? `<button class="task-inline-check" title="Toggle complete" type="button"><i class="fa-regular ${item.isCompleted ? 'fa-circle-check' : 'fa-circle'}"></i></button>`
        : '';

    let contentHtml = '';
    if (item.isLocked) {
        contentHtml = `
            <div class="note-content">
                <div class="card-locked-placeholder">
                    <i class="fa-solid fa-lock"></i>
                    <span>${escapeHtml(displayTitle || 'Locked note')}</span>
                </div>
            </div>
        `;
    } else {
        const snippetHtml = renderCardSnippetHtml(item.content || '');
        const { imgCount, pdfCount, codeCount } = getContentMediaCounts(item.content || '');
        const mediaPills = [];
        if (imgCount > 0) mediaPills.push(`<span class="card-media-pill"><i class="fa-regular fa-image"></i> ${imgCount}</span>`);
        if (pdfCount > 0) mediaPills.push(`<span class="card-media-pill"><i class="fa-regular fa-file-pdf"></i> ${pdfCount}</span>`);
        if (codeCount > 0) mediaPills.push(`<span class="card-media-pill"><i class="fa-solid fa-code"></i> ${codeCount}</span>`);

        let meetingPill = '';
        if (item.category === 'Meetings' && item.meetingTime) {
            const meetingDate = new Date(item.meetingTime);
            if (!isNaN(meetingDate)) {
                const isPast = meetingDate.getTime() < Date.now();
                const formatted = meetingDate.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                meetingPill = `<span class="meeting-badge ${isPast ? 'past' : ''}"><i class="fa-regular fa-clock"></i> ${escapeHtml(formatted)}</span>`;
            }
        }

        const badgesRow = (mediaPills.length || meetingPill)
            ? `<div class="note-attachment-badges">${meetingPill}${mediaPills.join('')}</div>`
            : '';

        contentHtml = `
            <div class="note-content">
                <div class="note-title-area">
                    <div class="note-title-left">
                        ${inlineCheckBtn}
                        <span class="note-title">${escapeHtml(displayTitle)}</span>
                    </div>
                    ${categoryBadge}
                </div>
                <span class="note-text">${snippetHtml}</span>
                ${badgesRow}
            </div>
        `;
    }

    li.innerHTML = `
        ${contentHtml}
        <div class="note-actions-wrapper">
            <span class="note-meta">${escapeHtml(timeStr)}</span>
            <div class="note-action-btns">
                <button class="note-card-btn pin-arrow-btn ${item.isPinned ? 'pinned' : ''}" title="Pin note" type="button"><i class="fa-solid fa-thumbtack"></i></button>
                <button class="note-card-btn delete-item-btn" title="Delete note" type="button"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>
    `;

    li.addEventListener('click', (e) => {
        if (e.target.closest('.note-card-btn') || e.target.closest('.task-inline-check')) return;
        if (item.isLocked) {
            promptSecurityPinGatekeeper(() => openNoteModal(item));
        } else {
            openNoteModal(item);
        }
    });

    li.querySelector('.pin-arrow-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        item.isPinned = !item.isPinned;
        await saveNote(item);
    });

    li.querySelector('.task-inline-check')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        item.isCompleted = !item.isCompleted;
        await saveNote(item);
    });

    li.querySelector('.delete-item-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (item.isLocked) {
            promptSecurityPinGatekeeper(() => deleteNoteWithUndo(item.id));
        } else {
            deleteNoteWithUndo(item.id);
        }
    });

    return li;
}

/** Create an empty-state placeholder element for lists with no cards. */
export function buildEmptyState(message = 'No notes here yet', icon = 'fa-regular fa-note-sticky') {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.innerHTML = `<i class="${icon}"></i><p>${escapeHtml(message)}</p>`;
    return empty;
}

/** Render the header sync status indicator pill. */
function renderSyncStatusPill() {
    const pill = document.getElementById('sync-status-pill');
    const textEl = document.getElementById('sync-status-text');
    if (!pill || !textEl) return;

    const { status, pendingCount } = getSyncStatus();
    pill.className = `sync-status-pill ${status}`;

    const labels = {
        synced: 'Synced',
        syncing: 'Syncing...',
        offline: pendingCount > 0 ? `Offline (${pendingCount} queued)` : 'Offline',
        guest: 'Guest (Local only)'
    };
    textEl.textContent = labels[status] || 'Local';
}

/** Update count pills in the sidebar navigation. */
function renderSidebarCounts() {
    const notes = getNotes();
    const counts = {
        'daily-notes': notes.filter(n => n.category === 'DailyNotes').length,
        'moments': notes.filter(n => n.category === 'Moments').length,
        'all-notes': notes.length,
        'tasks': notes.filter(n => isTaskCategory(n.category) && !n.isCompleted).length,
        'projects': notes.filter(n => n.category === 'Projects').length,
        'university': notes.filter(n => isUniversityCategory(n.category)).length,
        'ideas': notes.filter(n => n.category === 'Ideas').length,
        'meetings': notes.filter(n => n.category === 'Meetings').length,
        'courses': notes.filter(n => n.category === 'Courses').length,
        'books': notes.filter(n => n.category === 'Books').length,
        'personal': notes.filter(n => n.category === 'Personal').length,
        'drawing': notes.filter(n => n.category === 'Drawing').length
    };

    Object.entries(counts).forEach(([tabId, count]) => {
        const el = document.querySelector(`[data-nav-count="${tabId}"]`);
        if (el) el.textContent = String(count);
    });
}

/** Render all standard section note lists and the All Notes view. */
export function renderNotesLists() {
    const notes = getNotes();
    const query = getSearchQuery();
    const sorted = sortNotes(notes).filter(n => noteMatchesSearch(n, query));

    document.querySelectorAll('.tab-content .notes-list:not(#uni-subject-notes-list)').forEach(ul => {
        ul.innerHTML = '';
    });

    const allNotesList = document.getElementById('all-notes-list');
    if (allNotesList) {
        allNotesList.innerHTML = '';
        const filteredAll = sorted.filter(item => {
            if (allNotesFilter.pinnedOnly && !item.isPinned) return false;
            if (allNotesFilter.color !== 'all' && item.cardColor !== allNotesFilter.color) return false;
            return true;
        });

        if (filteredAll.length === 0) {
            allNotesList.appendChild(buildEmptyState(
                query || allNotesFilter.pinnedOnly || allNotesFilter.color !== 'all'
                    ? 'No notes match current filters'
                    : 'No notes saved yet'
            ));
        } else {
            filteredAll.forEach(item => {
                allNotesList.appendChild(buildNoteCardElement(item, { showCategoryBadge: true }));
            });
        }
    }

    const grouped = new Map();
    sorted.forEach(item => {
        if (isUniversityCategory(item.category)) return;
        if (!grouped.has(item.category)) grouped.set(item.category, []);
        grouped.get(item.category).push(item);
    });

    document.querySelectorAll('.tab-content[data-category], .task-pane[data-category]').forEach(container => {
        const category = container.getAttribute('data-category');
        if (!category || category === 'AllNotes' || category === 'Tasks' || category === 'University') return;

        const listEl = container.querySelector('.notes-list');
        if (!listEl) return;

        const items = grouped.get(category) || [];
        if (items.length === 0) {
            listEl.appendChild(buildEmptyState(query ? 'No matches in this section' : `Nothing in ${getCategoryLabel(category)} yet`));
        } else {
            items.forEach(item => listEl.appendChild(buildNoteCardElement(item)));
        }
    });

    renderSidebarCounts();
}

/** Initialize state subscription and All Notes filter controls. */
export function initRenderer() {
    const pinnedBtn = document.getElementById('filter-pinned-btn');
    pinnedBtn?.addEventListener('click', () => {
        allNotesFilter.pinnedOnly = !allNotesFilter.pinnedOnly;
        pinnedBtn.classList.toggle('active', allNotesFilter.pinnedOnly);
        renderNotesLists();
    });

    document.querySelectorAll('.filter-color-dot').forEach(dot => {
        dot.addEventListener('click', () => {
            document.querySelectorAll('.filter-color-dot').forEach(d => d.classList.remove('active'));
            dot.classList.add('active');
            allNotesFilter.color = dot.getAttribute('data-filter-color') || 'all';
            renderNotesLists();
        });
    });

    subscribeState((_, reason) => {
        if (reason === 'sync' || reason === 'auth') {
            renderSyncStatusPill();
        }
        if (['notes', 'search', 'auth'].includes(reason)) {
            renderNotesLists();
            renderSyncStatusPill();
        }
    });
    renderSyncStatusPill();
    renderNotesLists();
}
