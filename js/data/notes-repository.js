/**
 * Notes Repository — the ONLY module allowed to talk to Firebase RTDB or note caches.
 * Enforces strict local-only isolation in guest mode and dual-queue sync when online.
 */
import { ref, set, get, remove, child } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-database.js";
import { db } from '../config/firebase-config.js';
import {
    getCurrentUid,
    getNotes,
    setNotes,
    upsertNoteInState,
    removeNoteFromState,
    findNoteById,
    getUniversitySubjects,
    setUniversitySubjects,
    setSyncStatus
} from '../core/state.js';
import { isUniversityCategory, getUniversitySubjectName, getCategoryLabel } from '../core/categories.js';
import { showToast, showUndoToast } from '../core/toast.js';
import {
    getOfflineWriteQueue,
    setOfflineWriteQueue,
    stageOfflineWrite,
    purgeFromOfflineWriteQueue,
    getOfflineDeleteQueue,
    setOfflineDeleteQueue,
    stageOfflineDelete,
    getPendingSyncCount
} from './offline-queue.js';

const DEFAULT_UNI_SUBJECTS = ['Logic Design', 'Computer Architecture', 'Discrete Mathematics'];
let pendingDeleteTimers = new Map();

function cacheKey(uid) {
    return `cached_notes_${uid}`;
}

function subjectsKey(uid) {
    return `uni_subjects_${uid}`;
}

function writeLocalCache(uid, notes) {
    try {
        localStorage.setItem(cacheKey(uid), JSON.stringify(notes));
    } catch (err) {
        console.error('Failed to write local cache (quota exceeded?):', err);
        showToast('Local storage is full; try exporting and clearing large attachments.', 'warning', 5000);
    }
}

function readLocalCache(uid) {
    try {
        const raw = localStorage.getItem(cacheKey(uid));
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

/** Build a clean human-friendly title fallback when none was explicitly provided. */
function deriveDefaultTitle(rawContent, targetCategory) {
    const cleanFirstLine = String(rawContent || '')
        .replace(/\[(?:img|pdf|code):[\s\S]*?\]/g, '')
        .replace(/\[hl:([\s\S]*?)\]/g, '$1')
        .split('\n')[0]
        .trim();
    if (cleanFirstLine.length > 0) {
        return cleanFirstLine.length > 42 ? cleanFirstLine.slice(0, 42) + '...' : cleanFirstLine;
    }
    return getCategoryLabel(targetCategory);
}

/** Build a new structured note object matching the canonical schema. */
export function createNoteObject(rawContent, targetCategory, customTitle = '', extraFields = {}) {
    const uid = getCurrentUid();
    return {
        id: 'offline_' + Date.now() + Math.random().toString(36).slice(2, 7),
        title: customTitle || deriveDefaultTitle(rawContent, targetCategory),
        content: rawContent,
        category: targetCategory,
        userId: uid,
        timestamp: new Date().toISOString(),
        isPinned: false,
        isLocked: false,
        isCompleted: false,
        cardColor: 'green',
        ...extraFields
    };
}

/** Generate a permanent Firebase-safe ID for a note. */
function generateRemoteId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 11);
}

/** Drain pending offline deletions to Firebase before pulling remote state. */
async function dischargeOfflineDeletes(uid) {
    let deleteQueue = getOfflineDeleteQueue(uid);
    if (deleteQueue.length === 0) return;

    const succeeded = [];
    for (const targetId of deleteQueue) {
        try {
            await remove(ref(db, `users/${uid}/items/${targetId}`));
            succeeded.push(String(targetId));
        } catch {
            break;
        }
    }
    deleteQueue = deleteQueue.filter(id => !succeeded.includes(String(id)));
    setOfflineDeleteQueue(uid, deleteQueue);
}

/** Drain pending offline writes/updates to Firebase. */
async function dischargeOfflineWrites(uid) {
    let writeQueue = getOfflineWriteQueue(uid);
    if (writeQueue.length === 0) return;

    const succeeded = [];
    for (const queuedItem of writeQueue) {
        try {
            const originalId = String(queuedItem.id);
            if (originalId.startsWith('offline_')) {
                queuedItem.id = generateRemoteId();
            }
            queuedItem.userId = uid;
            await set(ref(db, `users/${uid}/items/${queuedItem.id}`), queuedItem);
            succeeded.push(originalId);
            succeeded.push(String(queuedItem.id));
        } catch {
            break;
        }
    }
    writeQueue = writeQueue.filter(item => !succeeded.includes(String(item.id)));
    setOfflineWriteQueue(uid, writeQueue);
}

/** Derive and merge persisted University subjects from local/remote sources and notes. */
function resolveUniversitySubjects(uid, notes, remoteSubjects = null) {
    let stored = [];
    try {
        stored = JSON.parse(localStorage.getItem(subjectsKey(uid)) || '[]');
    } catch {
        stored = [];
    }
    const merged = new Set([
        ...(Array.isArray(remoteSubjects) ? remoteSubjects : []),
        ...(Array.isArray(stored) ? stored : [])
    ]);

    notes.forEach(note => {
        if (isUniversityCategory(note.category)) {
            const name = getUniversitySubjectName(note.category);
            if (name) merged.add(name);
        }
    });

    if (merged.size === 0) {
        DEFAULT_UNI_SUBJECTS.forEach(sub => merged.add(sub));
    }

    const result = Array.from(merged);
    localStorage.setItem(subjectsKey(uid), JSON.stringify(result));
    setUniversitySubjects(result);
}

/** Persist the list of University subjects locally and to Firebase when signed in. */
export async function saveUniversitySubjectsList(subjects) {
    const uid = getCurrentUid();
    const unique = Array.from(new Set(subjects.map(s => s.trim()).filter(Boolean)));
    localStorage.setItem(subjectsKey(uid), JSON.stringify(unique));
    setUniversitySubjects(unique);

    if (uid !== 'guest' && navigator.onLine) {
        try {
            await set(ref(db, `users/${uid}/meta/subjects`), unique);
        } catch (err) {
            console.error('Failed to sync university subjects:', err);
        }
    }
}

/** Synchronize notes and subjects between localStorage and Firebase. */
export async function synchronizeNotes() {
    const uid = getCurrentUid();

    // Strict local-only isolation for guest mode
    if (uid === 'guest') {
        const localNotes = readLocalCache('guest');
        setNotes(localNotes);
        resolveUniversitySubjects('guest', localNotes);
        setSyncStatus('guest', 0);
        return;
    }

    if (!navigator.onLine) {
        const cached = readLocalCache(uid);
        setNotes(cached);
        resolveUniversitySubjects(uid, cached);
        setSyncStatus('offline', getPendingSyncCount(uid));
        return;
    }

    setSyncStatus('syncing', getPendingSyncCount(uid));

    try {
        await dischargeOfflineDeletes(uid);
        await dischargeOfflineWrites(uid);

        const [itemsSnap, subjectsSnap] = await Promise.all([
            get(child(ref(db), `users/${uid}/items`)),
            get(child(ref(db), `users/${uid}/meta/subjects`))
        ]);

        const rawItems = itemsSnap.val();
        const remoteItems = rawItems ? Object.values(rawItems) : [];
        const remoteSubjects = subjectsSnap.exists() ? subjectsSnap.val() : null;

        writeLocalCache(uid, remoteItems);
        setNotes(remoteItems);
        resolveUniversitySubjects(uid, remoteItems, remoteSubjects);
        setSyncStatus('synced', getPendingSyncCount(uid));
    } catch (err) {
        console.error('Firebase sync error:', err);
        const cached = readLocalCache(uid);
        setNotes(cached);
        resolveUniversitySubjects(uid, cached);
        setSyncStatus('offline', getPendingSyncCount(uid));
    }
}

/** Persist a new or updated note optimistically to state, cache, and Firebase. */
export async function saveNote(noteObject) {
    const uid = getCurrentUid();
    const isOfflineId = String(noteObject.id).startsWith('offline_');

    if (isOfflineId && navigator.onLine && uid !== 'guest') {
        noteObject.id = generateRemoteId();
    }
    noteObject.userId = uid;

    upsertNoteInState(noteObject);
    writeLocalCache(uid, getNotes());

    if (uid === 'guest') {
        setSyncStatus('guest', 0);
        return noteObject;
    }

    if (!navigator.onLine) {
        stageOfflineWrite(uid, noteObject);
        setSyncStatus('offline', getPendingSyncCount(uid));
        return noteObject;
    }

    try {
        setSyncStatus('syncing', getPendingSyncCount(uid));
        await set(ref(db, `users/${uid}/items/${noteObject.id}`), noteObject);
        setSyncStatus('synced', getPendingSyncCount(uid));
    } catch (err) {
        console.error('Firebase write error:', err);
        stageOfflineWrite(uid, noteObject);
        setSyncStatus('offline', getPendingSyncCount(uid));
    }
    return noteObject;
}

/** Delete a note optimistically with a 6-second Undo window before remote deletion. */
export function deleteNoteWithUndo(targetId) {
    const uid = getCurrentUid();
    const deletedNote = findNoteById(targetId);
    if (!deletedNote) return;

    removeNoteFromState(targetId);
    writeLocalCache(uid, getNotes());

    // Cancel any existing timer for this ID
    if (pendingDeleteTimers.has(targetId)) {
        clearTimeout(pendingDeleteTimers.get(targetId));
    }

    const timerId = setTimeout(async () => {
        pendingDeleteTimers.delete(targetId);
        purgeFromOfflineWriteQueue(uid, targetId);

        if (uid === 'guest') return;

        if (navigator.onLine && !String(targetId).startsWith('offline_')) {
            try {
                await remove(ref(db, `users/${uid}/items/${targetId}`));
                setSyncStatus('synced', getPendingSyncCount(uid));
            } catch {
                stageOfflineDelete(uid, targetId);
                setSyncStatus('offline', getPendingSyncCount(uid));
            }
        } else {
            stageOfflineDelete(uid, targetId);
            setSyncStatus('offline', getPendingSyncCount(uid));
        }
    }, 6000);

    pendingDeleteTimers.set(targetId, timerId);

    showUndoToast('Note removed', () => {
        clearTimeout(timerId);
        pendingDeleteTimers.delete(targetId);
        upsertNoteInState(deletedNote);
        writeLocalCache(uid, getNotes());
        showToast('Note restored', 'info', 2000);
    });
}

/** Export all notes and university subjects to a downloadable JSON backup file. */
export function exportBackupJson() {
    const payload = {
        app: 'my-brain',
        exportedAt: new Date().toISOString(),
        universitySubjects: getUniversitySubjects(),
        notes: getNotes()
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-brain-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${payload.notes.length} notes`, 'info');
}

/** Import notes from a JSON backup file and persist them. */
export async function importBackupJson(file) {
    if (!file) return;
    try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const importedNotes = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.notes) ? parsed.notes : null);
        if (!importedNotes) {
            showToast('Invalid backup file format.', 'error');
            return;
        }

        const existingIds = new Set(getNotes().map(n => String(n.id)));
        let importedCount = 0;

        for (const item of importedNotes) {
            if (!item || typeof item !== 'object' || !item.category) continue;
            const note = {
                ...createNoteObject(item.content || '', item.category, item.title || item.category),
                ...item
            };
            if (existingIds.has(String(note.id))) {
                note.id = 'offline_' + Date.now() + Math.random().toString(36).slice(2, 7);
            }
            await saveNote(note);
            importedCount++;
        }

        if (Array.isArray(parsed.universitySubjects)) {
            await saveUniversitySubjectsList([...getUniversitySubjects(), ...parsed.universitySubjects]);
        }

        showToast(`Imported ${importedCount} notes successfully`, 'info');
    } catch (err) {
        console.error('Import failed:', err);
        showToast('Failed to read backup file.', 'error');
    }
}
