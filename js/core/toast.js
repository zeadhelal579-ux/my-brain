/**
 * Non-blocking toast notifications and undo toast controller.
 */

let appToastTimer = null;
let undoToastTimer = null;

/** Show a temporary status notification toast. */
export function showToast(message, type = 'info', durationMs = 3500) {
    const toastEl = document.getElementById('app-toast');
    const msgEl = document.getElementById('app-toast-msg');
    if (!toastEl || !msgEl) return;

    msgEl.textContent = message;
    toastEl.className = `app-toast ${type}`;
    toastEl.classList.remove('hidden');

    clearTimeout(appToastTimer);
    appToastTimer = setTimeout(() => {
        toastEl.classList.add('hidden');
    }, durationMs);
}

/** Show the undo toast with an action callback for a grace window. */
export function showUndoToast(message, onUndo, durationMs = 6000) {
    const undoToast = document.getElementById('undo-toast');
    const undoMsg = document.getElementById('undo-toast-msg');
    const undoBtn = document.getElementById('undo-toast-btn');
    if (!undoToast || !undoMsg || !undoBtn) return;

    undoMsg.textContent = message;
    undoToast.classList.remove('hidden');

    const handleUndo = () => {
        hideUndoToast();
        if (typeof onUndo === 'function') onUndo();
    };

    undoBtn.onclick = handleUndo;

    clearTimeout(undoToastTimer);
    undoToastTimer = setTimeout(() => {
        undoToast.classList.add('hidden');
        undoBtn.onclick = null;
    }, durationMs);
}

/** Immediately hide the undo toast. */
export function hideUndoToast() {
    const undoToast = document.getElementById('undo-toast');
    const undoBtn = document.getElementById('undo-toast-btn');
    clearTimeout(undoToastTimer);
    if (undoToast) undoToast.classList.add('hidden');
    if (undoBtn) undoBtn.onclick = null;
}
