/**
 * Central reactive application state store (single source of truth).
 */

const state = {
    currentUser: null,
    notes: [],
    universitySubjects: [],
    searchQuery: '',
    selectedDate: null, // null = show all dates; Date = filter or header display
    syncStatus: 'guest', // 'guest' | 'synced' | 'syncing' | 'offline'
    pendingSyncCount: 0,
    currentEditingNote: null,
    activeTabId: 'daily-notes'
};

const listeners = new Set();

/** Subscribe to state updates. Returns an unsubscribe function. */
export function subscribeState(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** Notify all subscribed listeners about a state change. */
export function notifyStateChange(reason = 'update') {
    listeners.forEach(fn => {
        try {
            fn(state, reason);
        } catch (err) {
            console.error('State listener error:', err);
        }
    });
}

/** Return the active Firebase user or null in guest mode. */
export function getCurrentUser() {
    return state.currentUser;
}

/** Return the effective user ID ('guest' when signed out). */
export function getCurrentUid() {
    return state.currentUser ? state.currentUser.uid : 'guest';
}

/** Set the authenticated Firebase user. */
export function setCurrentUser(user) {
    state.currentUser = user || null;
    notifyStateChange('auth');
}

/** Return a copy of all notes currently loaded in state. */
export function getNotes() {
    return state.notes;
}

/** Replace the full notes array and trigger re-render. */
export function setNotes(notesArray) {
    state.notes = Array.isArray(notesArray) ? notesArray : [];
    notifyStateChange('notes');
}

/** Insert or update a single note in state without touching persistence. */
export function upsertNoteInState(note) {
    const idx = state.notes.findIndex(n => String(n.id) === String(note.id));
    if (idx > -1) {
        state.notes[idx] = note;
    } else {
        state.notes.push(note);
    }
    notifyStateChange('notes');
}

/** Remove a note by ID from in-memory state. */
export function removeNoteFromState(noteId) {
    const existing = state.notes.find(n => String(n.id) === String(noteId)) || null;
    state.notes = state.notes.filter(n => String(n.id) !== String(noteId));
    notifyStateChange('notes');
    return existing;
}

/** Find a single note by ID in state. */
export function findNoteById(noteId) {
    return state.notes.find(n => String(n.id) === String(noteId)) || null;
}

/** Get persisted University subject names. */
export function getUniversitySubjects() {
    return state.universitySubjects;
}

/** Replace persisted University subject names. */
export function setUniversitySubjects(subjects) {
    state.universitySubjects = Array.isArray(subjects) ? subjects : [];
    notifyStateChange('subjects');
}

/** Get the current global search query (lowercase trimmed). */
export function getSearchQuery() {
    return state.searchQuery;
}

/** Update the global search query and trigger UI filtering. */
export function setSearchQuery(query) {
    state.searchQuery = (query || '').trim().toLowerCase();
    notifyStateChange('search');
}

/** Get the active header date filter (or null). */
export function getSelectedDate() {
    return state.selectedDate;
}

/** Set the selected date for the header display. */
export function setSelectedDate(dateObj) {
    state.selectedDate = dateObj instanceof Date && !isNaN(dateObj) ? dateObj : null;
    notifyStateChange('date');
}

/** Update sync status and pending offline item count. */
export function setSyncStatus(status, pendingCount = 0) {
    state.syncStatus = status;
    state.pendingSyncCount = pendingCount;
    notifyStateChange('sync');
}

/** Get current sync status object. */
export function getSyncStatus() {
    return { status: state.syncStatus, pendingCount: state.pendingSyncCount };
}

/** Get the note currently open in the editor modal. */
export function getCurrentEditingNote() {
    return state.currentEditingNote;
}

/** Set the note currently open in the editor modal. */
export function setCurrentEditingNote(note) {
    state.currentEditingNote = note || null;
}

/** Get active sidebar tab ID. */
export function getActiveTabId() {
    return state.activeTabId;
}

/** Set active sidebar tab ID. */
export function setActiveTabId(tabId) {
    state.activeTabId = tabId;
    notifyStateChange('tab');
}
