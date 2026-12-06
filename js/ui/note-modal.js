/**
 * Rich Note Editor Modal: clean body editing, image/PDF/code/highlight/emoji tools,
 * dynamic category selector (preserving University subjects), and individual attachment removal.
 */
import {
    getCurrentEditingNote,
    setCurrentEditingNote,
    getUniversitySubjects
} from '../core/state.js';
import {
    parseNoteContent,
    serializeNoteContent,
    escapeHtml
} from '../core/content-format.js';
import {
    getMoveableCategories,
    isUniversityCategory,
    getUniversitySubjectName,
    buildUniversityCategory
} from '../core/categories.js';
import { saveNote, deleteNoteWithUndo } from '../data/notes-repository.js';
import { promptSecurityPinGatekeeper } from '../security/pin.js';
import { showToast } from '../core/toast.js';

let draftAttachments = { images: [], pdfs: [], codes: [] };

/** Open the global full-screen image lightbox. */
export function openImageLightbox(src) {
    const overlay = document.getElementById('image-lightbox');
    const img = document.getElementById('image-lightbox-img');
    if (overlay && img) {
        img.src = src;
        overlay.classList.remove('hidden');
    }
}

function populateModalCategories(currentCategory) {
    const select = document.getElementById('note-modal-category');
    if (!select) return;

    select.innerHTML = '';
    getMoveableCategories().forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat.id;
        opt.textContent = cat.label;
        select.appendChild(opt);
    });

    const subjects = new Set(getUniversitySubjects());
    if (isUniversityCategory(currentCategory)) {
        subjects.add(getUniversitySubjectName(currentCategory));
    }
    subjects.forEach(sub => {
        if (!sub) return;
        const opt = document.createElement('option');
        opt.value = buildUniversityCategory(sub);
        opt.textContent = `University — ${sub}`;
        select.appendChild(opt);
    });

    select.value = currentCategory || 'DailyNotes';
}

function openPdfAttachment(pdf) {
    try {
        const a = document.createElement('a');
        a.href = pdf.dataUrl;
        a.target = '_blank';
        a.download = pdf.name || 'document.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
    } catch {
        showToast('Unable to open PDF attachment.', 'error');
    }
}

function renderAttachmentsPreview() {
    const container = document.getElementById('note-modal-attachments');
    if (!container) return;
    container.innerHTML = '';

    draftAttachments.images.forEach((src, idx) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'attachment-item';

        const img = document.createElement('img');
        img.src = src;
        img.className = 'attachment-thumb';
        img.alt = 'Note attachment';
        img.addEventListener('click', () => openImageLightbox(src));

        const removeBtn = document.createElement('button');
        removeBtn.className = 'attachment-remove-btn';
        removeBtn.title = 'Remove image';
        removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        removeBtn.addEventListener('click', () => {
            draftAttachments.images.splice(idx, 1);
            renderAttachmentsPreview();
        });

        wrapper.appendChild(img);
        wrapper.appendChild(removeBtn);
        container.appendChild(wrapper);
    });

    draftAttachments.pdfs.forEach((pdf, idx) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'attachment-item';

        const chip = document.createElement('div');
        chip.className = 'attachment-pdf-chip';
        chip.title = pdf.name;
        chip.innerHTML = `<i class="fa-regular fa-file-pdf"></i><span>${escapeHtml(pdf.name)}</span>`;
        chip.addEventListener('click', () => openPdfAttachment(pdf));

        const removeBtn = document.createElement('button');
        removeBtn.className = 'attachment-remove-btn';
        removeBtn.title = 'Remove PDF';
        removeBtn.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        removeBtn.addEventListener('click', () => {
            draftAttachments.pdfs.splice(idx, 1);
            renderAttachmentsPreview();
        });

        wrapper.appendChild(chip);
        wrapper.appendChild(removeBtn);
        container.appendChild(wrapper);
    });

    draftAttachments.codes.forEach((codeText, idx) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'code-block-wrapper';
        wrapper.innerHTML = `
            <div class="code-block-actions">
                <button class="copy-code-btn" type="button">Copy</button>
                <button class="remove-code-btn" type="button" title="Remove code block">&times;</button>
            </div>
            <code>${escapeHtml(codeText)}</code>
        `;

        const copyBtn = wrapper.querySelector('.copy-code-btn');
        copyBtn?.addEventListener('click', () => {
            navigator.clipboard?.writeText(codeText);
            copyBtn.textContent = 'Copied!';
            setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1800);
        });

        wrapper.querySelector('.remove-code-btn')?.addEventListener('click', () => {
            draftAttachments.codes.splice(idx, 1);
            renderAttachmentsPreview();
        });

        container.appendChild(wrapper);
    });
}

function adjustTextareaHeight(textarea) {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(340, Math.max(160, textarea.scrollHeight)) + 'px';
}

function updateModalWordCount(text) {
    const wordCountEl = document.getElementById('note-modal-wordcount');
    if (!wordCountEl) return;
    const trimmed = String(text || '').trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = String(text || '').length;
    wordCountEl.textContent = `${words} word${words === 1 ? '' : 's'} · ${chars} chars`;
}

/** Open the note editor modal populated with the given note. */
export function openNoteModal(noteObject) {
    setCurrentEditingNote(noteObject);

    const overlay = document.getElementById('note-modal-overlay');
    const titleInput = document.getElementById('note-modal-title');
    const textarea = document.getElementById('note-modal-textarea');
    const pinBtn = document.getElementById('note-modal-pin');
    const lockBtn = document.getElementById('note-modal-lock');
    const timestampEl = document.getElementById('note-modal-timestamp');
    const emojiPanel = document.getElementById('emoji-picker-panel');

    const parsed = parseNoteContent(noteObject.content || '');
    draftAttachments = {
        images: [...parsed.images],
        pdfs: [...parsed.pdfs],
        codes: [...parsed.codes]
    };

    if (titleInput) titleInput.value = noteObject.title || '';
    if (textarea) textarea.value = parsed.bodyText;

    populateModalCategories(noteObject.category);

    document.querySelectorAll('#note-modal-colors .color-dot').forEach(dot => {
        dot.classList.toggle('active', dot.getAttribute('data-color') === noteObject.cardColor);
    });

    if (pinBtn) pinBtn.className = `modal-icon-btn ${noteObject.isPinned ? 'pinned' : ''}`;
    if (lockBtn) {
        lockBtn.innerHTML = noteObject.isLocked
            ? '<i class="fa-solid fa-lock"></i>'
            : '<i class="fa-solid fa-lock-open"></i>';
    }
    if (timestampEl) {
        timestampEl.textContent = noteObject.timestamp
            ? new Date(noteObject.timestamp).toLocaleString()
            : '';
    }
    emojiPanel?.classList.add('hidden');

    renderAttachmentsPreview();
    overlay?.classList.remove('hidden');
    adjustTextareaHeight(textarea);
    updateModalWordCount(textarea?.value || '');
}

function closeNoteModal() {
    document.getElementById('note-modal-overlay')?.classList.add('hidden');
    document.getElementById('emoji-picker-panel')?.classList.add('hidden');
    setCurrentEditingNote(null);
}

async function commitModalSave() {
    const note = getCurrentEditingNote();
    if (!note) return;

    const titleInput = document.getElementById('note-modal-title');
    const textarea = document.getElementById('note-modal-textarea');
    const categorySelect = document.getElementById('note-modal-category');

    note.title = (titleInput?.value || '').trim() || note.category;
    note.content = serializeNoteContent({
        bodyText: textarea?.value || '',
        images: draftAttachments.images,
        pdfs: draftAttachments.pdfs,
        codes: draftAttachments.codes
    });
    note.timestamp = new Date().toISOString();
    if (categorySelect && categorySelect.value) {
        note.category = categorySelect.value;
    }

    await saveNote(note);
    closeNoteModal();
    showToast('Note saved', 'info', 2000);
}

/** Initialize all Note Modal toolbars, shortcuts, and attachment handlers. */
export function initNoteModal() {
    const overlay = document.getElementById('note-modal-overlay');
    const textarea = document.getElementById('note-modal-textarea');
    const saveBtn = document.getElementById('note-modal-save');
    const closeBtn = document.getElementById('note-modal-close');
    const deleteBtn = document.getElementById('note-modal-delete');
    const pinBtn = document.getElementById('note-modal-pin');
    const lockBtn = document.getElementById('note-modal-lock');
    const attachImgBtn = document.getElementById('note-attach-image-btn');
    const imgInput = document.getElementById('note-image-input');
    const attachPdfBtn = document.getElementById('note-attach-pdf-btn');
    const pdfInput = document.getElementById('note-pdf-input');
    const attachCodeBtn = document.getElementById('note-attach-code-btn');
    const highlightBtn = document.getElementById('note-highlight-btn');
    const emojiBtn = document.getElementById('note-emoji-btn');
    const emojiPanel = document.getElementById('emoji-picker-panel');

    const codeDialog = document.getElementById('code-dialog-overlay');
    const codeDialogInput = document.getElementById('code-dialog-input');
    const codeDialogInsert = document.getElementById('code-dialog-insert');
    const codeDialogCancel = document.getElementById('code-dialog-cancel');

    textarea?.addEventListener('input', () => {
        adjustTextareaHeight(textarea);
        updateModalWordCount(textarea.value);
    });

    attachImgBtn?.addEventListener('click', () => imgInput?.click());
    imgInput?.addEventListener('change', (e) => {
        Array.from(e.target.files || []).forEach(file => {
            const reader = new FileReader();
            reader.onload = () => {
                draftAttachments.images.push(reader.result);
                renderAttachmentsPreview();
            };
            reader.readAsDataURL(file);
        });
        e.target.value = '';
    });

    attachPdfBtn?.addEventListener('click', () => pdfInput?.click());
    pdfInput?.addEventListener('change', (e) => {
        Array.from(e.target.files || []).forEach(file => {
            if (file.size > 4 * 1024 * 1024) {
                showToast(`"${file.name}" is over 4MB; large PDFs may exceed browser storage.`, 'warning', 4500);
            }
            const reader = new FileReader();
            reader.onload = () => {
                draftAttachments.pdfs.push({ name: file.name, dataUrl: reader.result });
                renderAttachmentsPreview();
            };
            reader.readAsDataURL(file);
        });
        e.target.value = '';
    });

    attachCodeBtn?.addEventListener('click', () => {
        if (codeDialog && codeDialogInput) {
            codeDialogInput.value = '';
            codeDialog.classList.remove('hidden');
            codeDialogInput.focus();
        }
    });

    codeDialogInsert?.addEventListener('click', () => {
        const snippet = codeDialogInput?.value || '';
        if (snippet.trim()) {
            draftAttachments.codes.push(snippet);
            renderAttachmentsPreview();
        }
        codeDialog?.classList.add('hidden');
    });

    codeDialogCancel?.addEventListener('click', () => {
        codeDialog?.classList.add('hidden');
    });

    highlightBtn?.addEventListener('click', () => {
        if (!textarea) return;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        if (start === end) {
            showToast('Select text inside the note to highlight it.', 'info', 2500);
            return;
        }
        const selected = textarea.value.slice(start, end);
        textarea.value = textarea.value.slice(0, start) + `[hl:${selected}]` + textarea.value.slice(end);
        adjustTextareaHeight(textarea);
    });

    emojiBtn?.addEventListener('click', () => {
        if (!emojiPanel) return;
        emojiPanel.classList.toggle('hidden');
        if (!emojiPanel.classList.contains('hidden') && !emojiPanel.hasChildNodes()) {
            const emojis = ['😊', '😂', '❤️', '🔥', '✅', '📌', '⭐', '🎯', '💡', '📅', '⏰', '📝', '🖊️', '📎', '📚', '🚀'];
            emojiPanel.innerHTML = emojis.map(em => `<span class="emoji-option">${em}</span>`).join('');
            emojiPanel.querySelectorAll('.emoji-option').forEach(el => {
                el.addEventListener('click', () => {
                    if (!textarea) return;
                    const pos = textarea.selectionStart ?? textarea.value.length;
                    textarea.value = textarea.value.slice(0, pos) + el.textContent + textarea.value.slice(pos);
                    textarea.focus();
                    emojiPanel.classList.add('hidden');
                });
            });
        }
    });

    document.querySelectorAll('#note-modal-colors .color-dot').forEach(dot => {
        dot.addEventListener('click', async () => {
            document.querySelectorAll('#note-modal-colors .color-dot').forEach(d => d.classList.remove('active'));
            dot.classList.add('active');
            const note = getCurrentEditingNote();
            if (note) {
                note.cardColor = dot.getAttribute('data-color');
                await saveNote(note);
            }
        });
    });

    pinBtn?.addEventListener('click', async () => {
        const note = getCurrentEditingNote();
        if (!note) return;
        note.isPinned = !note.isPinned;
        pinBtn.className = `modal-icon-btn ${note.isPinned ? 'pinned' : ''}`;
        await saveNote(note);
    });

    lockBtn?.addEventListener('click', () => {
        const note = getCurrentEditingNote();
        if (!note) return;
        promptSecurityPinGatekeeper(async () => {
            note.isLocked = !note.isLocked;
            lockBtn.innerHTML = note.isLocked
                ? '<i class="fa-solid fa-lock"></i>'
                : '<i class="fa-solid fa-lock-open"></i>';
            await saveNote(note);
            showToast(note.isLocked ? 'Note locked' : 'Note unlocked', 'info', 2000);
        });
    });

    saveBtn?.addEventListener('click', commitModalSave);
    closeBtn?.addEventListener('click', closeNoteModal);

    deleteBtn?.addEventListener('click', () => {
        const note = getCurrentEditingNote();
        if (!note) return;
        const id = note.id;
        closeNoteModal();
        deleteNoteWithUndo(id);
    });

    overlay?.addEventListener('click', (e) => {
        if (e.target === overlay) closeNoteModal();
    });

    document.addEventListener('keydown', (e) => {
        if (!overlay || overlay.classList.contains('hidden')) return;
        if (e.key === 'Escape') {
            if (codeDialog && !codeDialog.classList.contains('hidden')) {
                codeDialog.classList.add('hidden');
                return;
            }
            closeNoteModal();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            commitModalSave();
        }
    });
}
