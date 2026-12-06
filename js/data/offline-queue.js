/**
 * LocalStorage helpers for managing offline write and delete queues per user.
 */

function writeQueueKey(uid) {
    return `offline_write_queue_${uid}`;
}

function deleteQueueKey(uid) {
    return `offline_delete_queue_${uid}`;
}

/** Read queued note writes for a user. */
export function getOfflineWriteQueue(uid) {
    try {
        return JSON.parse(localStorage.getItem(writeQueueKey(uid)) || '[]');
    } catch {
        return [];
    }
}

/** Persist queued note writes for a user. */
export function setOfflineWriteQueue(uid, queue) {
    localStorage.setItem(writeQueueKey(uid), JSON.stringify(queue));
}

/** Add or update a note payload in the offline write queue. */
export function stageOfflineWrite(uid, notePayload) {
    const queue = getOfflineWriteQueue(uid);
    const idx = queue.findIndex(item => String(item.id) === String(notePayload.id));
    if (idx > -1) queue[idx] = notePayload;
    else queue.push(notePayload);
    setOfflineWriteQueue(uid, queue);
}

/** Remove a note ID from the offline write queue (e.g., deleted before syncing). */
export function purgeFromOfflineWriteQueue(uid, noteId) {
    const queue = getOfflineWriteQueue(uid);
    const next = queue.filter(item => String(item.id) !== String(noteId));
    if (next.length !== queue.length) {
        setOfflineWriteQueue(uid, next);
    }
}

/** Read queued note deletions for a user. */
export function getOfflineDeleteQueue(uid) {
    try {
        return JSON.parse(localStorage.getItem(deleteQueueKey(uid)) || '[]');
    } catch {
        return [];
    }
}

/** Persist queued note deletions for a user. */
export function setOfflineDeleteQueue(uid, queue) {
    localStorage.setItem(deleteQueueKey(uid), JSON.stringify(queue));
}

/** Stage a synced note ID for deletion once connectivity is restored. */
export function stageOfflineDelete(uid, noteId) {
    if (String(noteId).startsWith('offline_')) return;
    const queue = getOfflineDeleteQueue(uid);
    if (!queue.includes(String(noteId))) {
        queue.push(String(noteId));
        setOfflineDeleteQueue(uid, queue);
    }
}

/** Count total pending offline operations for status display. */
export function getPendingSyncCount(uid) {
    if (!uid || uid === 'guest') return 0;
    return getOfflineWriteQueue(uid).length + getOfflineDeleteQueue(uid).length;
}
