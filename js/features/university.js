/**
 * University feature: persisted subjects grid with note counts,
 * subject creation/deletion, and per-subject study notes view.
 */
import {
    getNotes,
    getUniversitySubjects,
    getSearchQuery,
    subscribeState
} from '../core/state.js';
import {
    buildUniversityCategory
} from '../core/categories.js';
import { escapeHtml } from '../core/content-format.js';
import {
    createNoteObject,
    saveNote,
    saveUniversitySubjectsList
} from '../data/notes-repository.js';
import {
    buildNoteCardElement,
    buildEmptyState,
    sortNotes,
    noteMatchesSearch
} from '../ui/render.js';
import { showToast } from '../core/toast.js';

let activeSubject = null;

function renderSubjectsGrid() {
    const listEl = document.getElementById('uni-subjects-list');
    if (!listEl) return;

    const subjects = getUniversitySubjects();
    const notes = getNotes();
    listEl.innerHTML = '';

    if (subjects.length === 0) {
        listEl.appendChild(buildEmptyState('No subjects yet. Add one above!', 'fa-solid fa-graduation-cap'));
        return;
    }

    subjects.forEach(subjectName => {
        const category = buildUniversityCategory(subjectName);
        const count = notes.filter(n => n.category === category).length;

        const li = document.createElement('li');
        li.innerHTML = `
            <button class="subject-delete-btn" title="Remove subject" type="button"><i class="fa-solid fa-xmark"></i></button>
            <i class="fa-regular fa-folder-open subject-icon"></i>
            <span>${escapeHtml(subjectName)}</span>
            <span class="subject-meta-count">${count} note${count === 1 ? '' : 's'}</span>
        `;

        li.addEventListener('click', (e) => {
            if (e.target.closest('.subject-delete-btn')) return;
            openSubjectDetail(subjectName);
        });

        li.querySelector('.subject-delete-btn')?.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (count > 0) {
                showToast(`Delete or move the ${count} note(s) inside "${subjectName}" first.`, 'warning', 3500);
                return;
            }
            const next = subjects.filter(s => s !== subjectName);
            await saveUniversitySubjectsList(next);
            showToast(`Removed subject "${subjectName}"`, 'info', 2000);
        });

        listEl.appendChild(li);
    });
}

function renderActiveSubjectNotes() {
    if (!activeSubject) return;
    const listEl = document.getElementById('uni-subject-notes-list');
    if (!listEl) return;

    const category = buildUniversityCategory(activeSubject);
    const query = getSearchQuery();
    const items = sortNotes(getNotes().filter(n => n.category === category))
        .filter(n => noteMatchesSearch(n, query));

    listEl.innerHTML = '';
    if (items.length === 0) {
        listEl.appendChild(buildEmptyState(`No study notes in ${activeSubject} yet`));
    } else {
        items.forEach(item => listEl.appendChild(buildNoteCardElement(item)));
    }
}

function openSubjectDetail(subjectName) {
    activeSubject = subjectName;
    const subjectsView = document.getElementById('uni-subjects-view');
    const notesView = document.getElementById('uni-subject-notes-view');
    const backBtn = document.getElementById('uni-back-btn');
    const titleEl = document.getElementById('uni-current-subject-title');

    subjectsView?.classList.add('hidden');
    notesView?.classList.remove('hidden');
    backBtn?.classList.remove('hidden');
    if (titleEl) {
        titleEl.textContent = subjectName;
        titleEl.classList.remove('hidden');
    }

    renderActiveSubjectNotes();
}

function closeSubjectDetail() {
    activeSubject = null;
    document.getElementById('uni-subjects-view')?.classList.remove('hidden');
    document.getElementById('uni-subject-notes-view')?.classList.add('hidden');
    document.getElementById('uni-back-btn')?.classList.add('hidden');
    document.getElementById('uni-current-subject-title')?.classList.add('hidden');
    renderSubjectsGrid();
}

/** Initialize University subject management and per-subject note creation. */
export function initUniversity() {
    const subjectInput = document.getElementById('uni-subject-input');
    const addSubjectBtn = document.getElementById('uni-add-subject-btn');
    const backBtn = document.getElementById('uni-back-btn');
    const notesView = document.getElementById('uni-subject-notes-view');
    const noteInput = notesView?.querySelector('.note-input');
    const addNoteBtn = notesView?.querySelector('.add-btn');

    const handleAddSubject = async () => {
        const name = subjectInput?.value.trim();
        if (!name) return;
        const subjects = getUniversitySubjects();
        if (!subjects.includes(name)) {
            await saveUniversitySubjectsList([...subjects, name]);
        }
        if (subjectInput) subjectInput.value = '';
        openSubjectDetail(name);
    };

    addSubjectBtn?.addEventListener('click', handleAddSubject);
    subjectInput?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleAddSubject();
    });

    const handleAddSubjectNote = async () => {
        if (!activeSubject || !noteInput) return;
        const text = noteInput.value.trim();
        if (!text) return;
        await saveNote(createNoteObject(text, buildUniversityCategory(activeSubject), activeSubject));
        noteInput.value = '';
    };

    addNoteBtn?.addEventListener('click', handleAddSubjectNote);
    noteInput?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleAddSubjectNote();
    });

    backBtn?.addEventListener('click', closeSubjectDetail);

    subscribeState((_, reason) => {
        if (['notes', 'subjects', 'search', 'auth'].includes(reason)) {
            renderSubjectsGrid();
            if (activeSubject) renderActiveSubjectNotes();
        }
    });

    renderSubjectsGrid();
}
