/**
 * Application entry point: boots all UI, security, auth, sync, and feature modules.
 */
import { initAuth } from './auth/auth.js';
import { initPinSecurity } from './security/pin.js';
import { initSpeechRecognition } from './voice/speech.js';
import { initRenderer } from './ui/render.js';
import { initNoteModal } from './ui/note-modal.js';
import { initNavigation } from './ui/navigation.js';
import { initTasks } from './features/tasks.js';
import { initUniversity } from './features/university.js';
import { initBooks } from './features/books.js';
import { initMeetings } from './features/meetings.js';
import { initDrawing } from './features/drawing.js';
import { synchronizeNotes } from './data/notes-repository.js';

function bootstrapApp() {
    initRenderer();
    initNavigation();
    initNoteModal();
    initTasks();
    initUniversity();
    initBooks();
    initMeetings();
    initDrawing();
    initSpeechRecognition();
    initAuth();
    initPinSecurity();

    window.addEventListener('online', synchronizeNotes);
    window.addEventListener('offline', synchronizeNotes);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrapApp);
} else {
    bootstrapApp();
}
