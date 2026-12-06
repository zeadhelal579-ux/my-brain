/**
 * Books feature: structured Book / Chapter / Page logger.
 */
import { createNoteObject, saveNote } from '../data/notes-repository.js';
import { showToast } from '../core/toast.js';

/** Initialize the structured book input form. */
export function initBooks() {
    const titleInput = document.getElementById('bk-title');
    const chapterInput = document.getElementById('bk-chapter');
    const pageInput = document.getElementById('bk-page');
    const addBtn = document.getElementById('custom-book-btn');

    const submitBook = async () => {
        const bookTitle = (titleInput?.value || '').trim();
        if (!bookTitle) {
            showToast('Please enter a book name.', 'warning', 2000);
            return;
        }
        const chapter = (chapterInput?.value || '').trim();
        const page = (pageInput?.value || '').trim();

        let compiled = `Book: ${bookTitle}`;
        if (chapter) compiled += ` | Chapter: ${chapter}`;
        if (page) compiled += ` | Page: ${page}`;

        await saveNote(createNoteObject(compiled, 'Books', bookTitle));

        if (titleInput) titleInput.value = '';
        if (chapterInput) chapterInput.value = '';
        if (pageInput) pageInput.value = '';
    };

    addBtn?.addEventListener('click', submitBook);
    [titleInput, chapterInput, pageInput].forEach(input => {
        input?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') submitBook();
        });
    });
}
