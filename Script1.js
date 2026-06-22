import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { getDatabase, ref, set, get, remove, child } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-database.js";

// ==========================================================================
// DOM Element Declarations
// ==========================================================================
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const userProfile = document.getElementById('user-profile');
const userNameSpan = document.getElementById('user-name');
const focusBtn = document.getElementById('focus-btn');
const searchContainer = document.getElementById('search-container');
const globalSearch = document.getElementById('global-search');
const currentDateTitle = document.getElementById('current-date-title');
const calendarBtn = document.getElementById('calendar-btn');
const datePicker = document.getElementById('date-picker');

const undoToast = document.getElementById('undo-toast');
const undoToastBtn = document.getElementById('undo-toast-btn');
const undoToastMsg = document.getElementById('undo-toast-msg');

const pinModalOverlay = document.getElementById('pin-modal-overlay');
const pinDotsContainer = document.getElementById('pin-dots');
const pinErrorMsg = document.getElementById('pin-error-msg');
const pinCancelBtn = document.getElementById('pin-cancel-btn');
const pinBackspaceBtn = document.getElementById('pin-backspace-btn');

const quickCaptureBar = document.getElementById('quick-capture-bar');
const quickCaptureInput = document.getElementById('quick-capture-input');
const quickCaptureClose = document.getElementById('quick-capture-close');

const noteModalOverlay = document.getElementById('note-modal-overlay');
const noteModalTitle = document.getElementById('note-modal-title');
const noteModalTextarea = document.getElementById('note-modal-textarea');
const noteModalSaveBtn = document.getElementById('note-modal-save');
const noteModalCloseBtn = document.getElementById('note-modal-close');
const noteModalDeleteBtn = document.getElementById('note-modal-delete');
const noteModalPinBtn = document.getElementById('note-modal-pin');
const noteModalLockBtn = document.getElementById('note-modal-lock');
const noteModalColors = document.getElementById('note-modal-colors');
const noteModalAttachments = document.getElementById('note-modal-attachments');
const noteModalCategory = document.getElementById('note-modal-category');
const noteHighlightBtn = document.getElementById('note-highlight-btn');
const noteEmojiBtn = document.getElementById('note-emoji-btn');
const emojiPickerPanel = document.getElementById('emoji-picker-panel');

const canvas = document.getElementById('drawing-canvas');
const ctx = canvas ? canvas.getContext('2d') : null;
const penColorPicker = document.getElementById('pen-color-picker');
const penSizeRange = document.getElementById('pen-size-range');
const eraserBtn = document.getElementById('eraser-btn');
const penToolBtn = document.getElementById('pen-tool-btn');
const rectToolBtn = document.getElementById('rect-tool-btn');
const circleToolBtn = document.getElementById('circle-tool-btn');
const straightLineToggle = document.getElementById('straight-line-toggle');
const undoDrawBtn = document.getElementById('undo-draw-btn');
const clearDrawBtn = document.getElementById('clear-draw-btn');
const saveDrawingBtn = document.getElementById('save-drawing-btn');
const drawingNotesInput = document.getElementById('drawing-notes-input');
const drawingGalleryList = document.getElementById('drawing-gallery-list');
const drawingImageInput = document.getElementById('drawing-image-input');
const imageUnderlayBtn = document.getElementById('image-underlay-btn');

// State Engine Variables
let currentUser = null;
let appNotesState = [];
let lastDeletedItem = null;
let deleteTimeoutToken = null;
let systemSecurityPin = localStorage.getItem('system_security_pin') || '';
let currentPinCallback = null;
let tabKeyPressCount = 0;
let tabKeyTimeoutToken = null;
let currentEditingNote = null;
let noteAttachmentsBuffer = [];

let isDrawingActive = false;
let startX, startY;
let canvasSnapshot = null;
let drawingHistory = [];
let currentSelectedTool = 'pen';
let isSnapToLineActive = false;
let canvasBackgroundUnderlay = null;

// ==========================================================================
// Firebase Config — direct connection, no backend needed
// ==========================================================================
const firebaseConfig = {
    apiKey: "AIzaSyBSjc2nSlXpJs3lQ6H2pG_RTtnW1FlVRUA",
    authDomain: "braindumpapp-e3777.firebaseapp.com",
    projectId: "braindumpapp-e3777",
    storageBucket: "braindumpapp-e3777.firebasestorage.app",
    messagingSenderId: "99304325929",
    appId: "1:99304325929:web:4f7893eeccb72ae628ad38",
    measurementId: "G-Z5SY33D9XK",
    databaseURL: "https://braindumpapp-e3777-default-rtdb.firebaseio.com"
};

const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getDatabase(firebaseApp);
const googleAuthProvider = new GoogleAuthProvider();

getRedirectResult(auth).catch(err => console.error("Redirect lifecycle initialization failed:", err));

onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;
        userNameSpan.textContent = user.displayName;
        if (user.photoURL) document.getElementById('user-avatar').src = user.photoURL;
        loginBtn.classList.add('hidden');
        userProfile.classList.remove('hidden');
    } else {
        currentUser = null;
        loginBtn.classList.remove('hidden');
        userProfile.classList.add('hidden');
    }
    synchronizeDashboardData();
});

loginBtn.addEventListener('click', () => signInWithRedirect(auth, googleAuthProvider).catch(e => console.error(e)));
logoutBtn.addEventListener('click', () => signOut(auth).catch(e => console.error(e)));

// ==========================================================================
// Native Initialization & Global Core Handlers
// ==========================================================================
const options = { weekday: 'long', month: 'short', day: 'numeric' };
currentDateTitle.textContent = new Date().toLocaleDateString('en-US', options);

if (calendarBtn && datePicker) {
    calendarBtn.addEventListener('click', () => {
        if (typeof datePicker.showPicker === 'function') datePicker.showPicker();
        else { datePicker.focus(); datePicker.click(); }
    });
    datePicker.addEventListener('change', (e) => {
        if (e.target.value) currentDateTitle.textContent = new Date(e.target.value).toLocaleDateString('en-US', options);
    });
}

focusBtn.addEventListener('click', () => document.body.classList.toggle('focus-mode'));

document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchContainer.classList.toggle('hidden');
        if (!searchContainer.classList.contains('hidden')) globalSearch.focus();
    }
    if (e.key === 'Tab') {
        tabKeyPressCount++;
        clearTimeout(tabKeyTimeoutToken);
        tabKeyTimeoutToken = setTimeout(() => { tabKeyPressCount = 0; }, 600);
        if (tabKeyPressCount === 3) {
            e.preventDefault();
            tabKeyPressCount = 0;
            quickCaptureBar.classList.remove('hidden');
            quickCaptureInput.focus();
        }
    }
});

quickCaptureInput.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
        quickCaptureBar.classList.add('hidden');
        quickCaptureInput.value = '';
    } else if (e.key === 'Enter') {
        const textValue = quickCaptureInput.value.trim();
        if (!textValue) return;
        const notePayload = createStructuredNoteObject(textValue, "Moments");
        await routePersistNoteItem(notePayload);
        quickCaptureInput.value = '';
        quickCaptureBar.classList.add('hidden');
    }
});
quickCaptureClose.addEventListener('click', () => {
    quickCaptureBar.classList.add('hidden');
    quickCaptureInput.value = '';
});

const navLinks = document.querySelectorAll('.nav-links li');
const tabContents = document.querySelectorAll('.tab-content');
navLinks.forEach(link => {
    link.addEventListener('click', () => {
        const destinationTarget = link.getAttribute('data-target');
        if (destinationTarget === 'meetings') {
            const timeElement = document.getElementById('meeting-time-input');
            if (timeElement && typeof timeElement.showPicker === 'function') {
                setTimeout(() => timeElement.showPicker(), 50);
            }
        }
        navLinks.forEach(nl => nl.classList.remove('active'));
        tabContents.forEach(tc => tc.classList.remove('active'));
        link.classList.add('active');
        const targetTab = document.getElementById(destinationTarget);
        if (targetTab) targetTab.classList.add('active');
    });
});

globalSearch.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    document.querySelectorAll('.cards-grid li').forEach(card => {
        card.style.display = card.textContent.toLowerCase().includes(term) ? 'flex' : 'none';
    });
});

// ==========================================================================
// PIN Security
// ==========================================================================
let runningPinInputArray = [];

function promptSecurityPinGatekeeper(onSuccessCallback, isRequired = false) {
    if (!systemSecurityPin) {
        const initialPinPrompt = prompt("Setup your permanent 4-digit security PIN:");
        if (initialPinPrompt && initialPinPrompt.trim().length === 4 && !isNaN(initialPinPrompt)) {
            systemSecurityPin = initialPinPrompt.trim();
            localStorage.setItem('system_security_pin', systemSecurityPin);
        } else {
            alert("Invalid initial setup configuration PIN.");
            return;
        }
    }
    currentPinCallback = onSuccessCallback;
    runningPinInputArray = [];
    updatePinIndicatorDots();
    pinErrorMsg.classList.add('hidden');
    pinModalOverlay.classList.remove('hidden');
    if (isRequired) pinCancelBtn.dataset.required = 'true';
    else delete pinCancelBtn.dataset.required;
}

document.querySelectorAll('.pin-key[data-key]').forEach(keyElement => {
    keyElement.addEventListener('click', () => {
        const numberVal = keyElement.getAttribute('data-key');
        if (runningPinInputArray.length < 4) {
            runningPinInputArray.push(numberVal);
            updatePinIndicatorDots();
        }
        if (runningPinInputArray.length === 4) {
            if (runningPinInputArray.join('') === systemSecurityPin) {
                pinModalOverlay.classList.add('hidden');
                if (currentPinCallback) currentPinCallback();
                currentPinCallback = null;
            } else {
                pinErrorMsg.classList.remove('hidden');
                runningPinInputArray = [];
                updatePinIndicatorDots();
            }
        }
    });
});

pinBackspaceBtn.addEventListener('click', () => {
    runningPinInputArray.pop();
    updatePinIndicatorDots();
});

pinCancelBtn.addEventListener('click', () => {
    if (pinCancelBtn.dataset.required === 'true') {
        runningPinInputArray = [];
        updatePinIndicatorDots();
        pinErrorMsg.classList.add('hidden');
        return;
    }
    pinModalOverlay.classList.add('hidden');
    currentPinCallback = null;
});

function updatePinIndicatorDots() {
    const dotsList = pinDotsContainer.querySelectorAll('.pin-dot');
    dotsList.forEach((dot, index) => {
        if (index < runningPinInputArray.length) dot.classList.add('filled');
        else dot.classList.remove('filled');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    promptSecurityPinGatekeeper(() => { }, true);
});

// ==========================================================================
// Speech Recognition
// ==========================================================================
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRecognition) {
    const speechEngineInstance = new SpeechRecognition();
    speechEngineInstance.continuous = false;
    speechEngineInstance.interimResults = false;
    speechEngineInstance.lang = 'ar-EG';

    document.querySelectorAll('.audio-btn').forEach(audioTrigger => {
        audioTrigger.addEventListener('click', () => {
            const inputField = audioTrigger.parentElement.querySelector('.note-input');
            if (audioTrigger.classList.contains('recording')) {
                speechEngineInstance.stop();
                return;
            }
            audioTrigger.classList.add('recording');
            speechEngineInstance.start();
            speechEngineInstance.onresult = (evt) => {
                const transcribedOutputText = evt.results[0][0].transcript;
                inputField.value += (inputField.value ? ' ' : '') + transcribedOutputText;
            };
            speechEngineInstance.onerror = () => audioTrigger.classList.remove('recording');
            speechEngineInstance.onend = () => audioTrigger.classList.remove('recording');
        });
    });
}

// ==========================================================================
// Core Data Sync — Direct Firebase (No Backend)
// ==========================================================================
async function synchronizeDashboardData() {
    const currentUid = currentUser ? currentUser.uid : 'guest';

    if (navigator.onLine && currentUid !== 'guest') {
        await dischargeOfflineQueueToServer(currentUid);
    }

    if (!navigator.onLine) {
        loadOfflineCachedData(currentUid);
        return;
    }

    try {
        const snapshot = await get(child(ref(db), `users/${currentUid}/items`));
        const data = snapshot.val();
        const remoteItems = data ? Object.values(data) : [];
        localStorage.setItem(`cached_notes_${currentUid}`, JSON.stringify(remoteItems));
        appNotesState = remoteItems;
        renderItemsToUI(appNotesState);
    } catch (err) {
        console.error("Firebase sync error:", err);
        loadOfflineCachedData(currentUid);
    }
}

function loadOfflineCachedData(uid) {
    const stringifiedCacheData = localStorage.getItem(`cached_notes_${uid}`);
    appNotesState = stringifiedCacheData ? JSON.parse(stringifiedCacheData) : [];
    renderItemsToUI(appNotesState);
}

async function dischargeOfflineQueueToServer(uid) {
    const queueKey = `offline_write_queue_${uid}`;
    let writeQueue = JSON.parse(localStorage.getItem(queueKey) || "[]");
    if (writeQueue.length === 0) return;

    let activeSuccessfulDischarges = [];
    for (let queuedItem of writeQueue) {
        try {
            if (String(queuedItem.id).startsWith("offline_")) {
                queuedItem.id = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
            }
            await set(ref(db, `users/${uid}/items/${queuedItem.id}`), queuedItem);
            activeSuccessfulDischarges.push(queuedItem.id);
        } catch (e) {
            break;
        }
    }
    writeQueue = writeQueue.filter(item => !activeSuccessfulDischarges.includes(item.id));
    localStorage.setItem(queueKey, JSON.stringify(writeQueue));
}

// ==========================================================================
// UI Rendering
// ==========================================================================
function renderItemsToUI(items) {
    document.querySelectorAll('.notes-list').forEach(listBlock => listBlock.innerHTML = '');
    const allNotesListElement = document.getElementById('all-notes-list');
    if (allNotesListElement) allNotesListElement.innerHTML = '';

    const processedDisplayArray = sortNotesStructuralOrder(items);

    processedDisplayArray.forEach(noteItem => {
        const cardLiElement = buildNoteCardElementDOM(noteItem);

        if (allNotesListElement) {
            allNotesListElement.appendChild(cardLiElement.cloneNode(true));
        }

        if (noteItem.category.startsWith("University_Sub_")) {
            const currentSubViewActiveCategory = document.getElementById('uni-subject-notes-list');
            const targetActiveSubSubjectId = "University_Sub_" + (document.getElementById('uni-current-subject-title')?.textContent || '');
            if (currentSubViewActiveCategory && noteItem.category === targetActiveSubSubjectId) {
                currentSubViewActiveCategory.appendChild(cardLiElement.cloneNode(true));
            }
        } else {
            const matchingSectionBlock = document.querySelector(`.tab-content[data-category="${noteItem.category}"]`);
            if (matchingSectionBlock) {
                const innerNotesList = matchingSectionBlock.querySelector('.notes-list');
                if (innerNotesList) innerNotesList.appendChild(cardLiElement.cloneNode(true));
            }
        }
    });

    attachRuntimeCardNodeListeners();
    renderUniversitySubjectsView();
}

function sortNotesStructuralOrder(notes) {
    return [...notes].sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return new Date(b.timestamp || 0) - new Date(a.timestamp || 0);
    });
}

function buildNoteCardElementDOM(item) {
    const cardNode = document.createElement('li');
    cardNode.setAttribute('data-id', item.id);

    if (item.cardColor) cardNode.classList.add(`color-${item.cardColor}`);
    if (item.isLocked) cardNode.classList.add('card-locked');
    if (item.isCompleted) cardNode.classList.add('task-item-done');

    const plainContentSnippet = extractTextBodySnippet(item.content);
    const executionTimestampString = item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

    cardNode.innerHTML = `
        <div class="note-content">
            <div class="note-title-area">
                <span class="note-title">${escapeHtml(item.title || item.category)}</span>
            </div>
            <span class="note-text">${escapeHtml(plainContentSnippet)}</span>
        </div>
        <div class="note-actions-wrapper">
            <span class="note-meta">${executionTimestampString}</span>
            <div class="note-action-btns">
                <button class="note-card-btn pin-arrow-btn ${item.isPinned ? 'pinned' : ''}" title="Pin"><i class="fa-solid fa-thumbtack"></i></button>
                ${item.category.startsWith("Tasks") ? `<button class="note-card-btn task-check-toggle-btn"><i class="fa-regular ${item.isCompleted ? 'fa-circle-check' : 'fa-circle'}"></i></button>` : ''}
                <button class="note-card-btn delete-item-btn"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>
    `;
    return cardNode;
}

function extractTextBodySnippet(contentString) {
    if (!contentString) return "";
    return contentString.replace(/\[img:.*?\]/g, '').replace(/\[pdf:.*?\]/g, '').replace(/\[code:([\s\S]*?)\]/g, '$1').trim();
}

function attachRuntimeCardNodeListeners() {
    document.querySelectorAll('.cards-grid li').forEach(cardElement => {
        const noteId = cardElement.getAttribute('data-id');
        const internalTargetNote = appNotesState.find(n => String(n.id) === String(noteId));
        if (!internalTargetNote) return;

        cardElement.addEventListener('click', (e) => {
            if (e.target.closest('.note-card-btn')) return;
            if (internalTargetNote.isLocked) {
                promptSecurityPinGatekeeper(() => launchNoteModalEditor(internalTargetNote));
            } else {
                launchNoteModalEditor(internalTargetNote);
            }
        });

        const pinBtn = cardElement.querySelector('.pin-arrow-btn');
        if (pinBtn) {
            pinBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                internalTargetNote.isPinned = !internalTargetNote.isPinned;
                await routePersistNoteItem(internalTargetNote);
            });
        }

        const checkToggleBtn = cardElement.querySelector('.task-check-toggle-btn');
        if (checkToggleBtn) {
            checkToggleBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                internalTargetNote.isCompleted = !internalTargetNote.isCompleted;
                await routePersistNoteItem(internalTargetNote);
            });
        }

        const deleteBtn = cardElement.querySelector('.delete-item-btn');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (internalTargetNote.isLocked) {
                    promptSecurityPinGatekeeper(() => executeDestructiveItemRemoval(internalTargetNote.id));
                } else {
                    executeDestructiveItemRemoval(internalTargetNote.id);
                }
            });
        }
    });
}

// ==========================================================================
// Persistence — Direct Firebase
// ==========================================================================
function createStructuredNoteObject(rawContent, targetCategory, customTitle = "") {
    const currentUid = currentUser ? currentUser.uid : 'guest';
    return {
        id: "offline_" + Date.now() + Math.random().toString(36).substr(2, 5),
        title: customTitle || targetCategory,
        content: rawContent,
        category: targetCategory,
        userId: currentUid,
        timestamp: new Date().toISOString(),
        isPinned: false,
        isLocked: false,
        isCompleted: false,
        cardColor: 'green'
    };
}

async function routePersistNoteItem(noteObject) {
    const currentUid = currentUser ? currentUser.uid : 'guest';

    // Assign real ID if it's still an offline placeholder
    if (String(noteObject.id).startsWith("offline_") && navigator.onLine && currentUid !== 'guest') {
        noteObject.id = Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    }

    const existenceIndex = appNotesState.findIndex(n => String(n.id) === String(noteObject.id));
    if (existenceIndex > -1) appNotesState[existenceIndex] = noteObject;
    else appNotesState.push(noteObject);

    localStorage.setItem(`cached_notes_${currentUid}`, JSON.stringify(appNotesState));
    renderItemsToUI(appNotesState);

    if (!navigator.onLine || currentUid === 'guest') {
        stageOfflineQueueWrite(noteObject, currentUid);
        return;
    }

    try {
        await set(ref(db, `users/${currentUid}/items/${noteObject.id}`), noteObject);
    } catch (err) {
        console.error("Firebase write error:", err);
        stageOfflineQueueWrite(noteObject, currentUid);
    }
}

function stageOfflineQueueWrite(payload, uid) {
    const queueKey = `offline_write_queue_${uid}`;
    let currentQueue = JSON.parse(localStorage.getItem(queueKey) || "[]");
    const matchIndex = currentQueue.findIndex(q => String(q.id) === String(payload.id));
    if (matchIndex > -1) currentQueue[matchIndex] = payload;
    else currentQueue.push(payload);
    localStorage.setItem(queueKey, JSON.stringify(currentQueue));
}

// ==========================================================================
// Note Modal
// ==========================================================================
function launchNoteModalEditor(noteObject) {
    currentEditingNote = noteObject;
    noteModalTitle.value = noteObject.title || '';
    noteModalTextarea.value = noteObject.content || '';

    if (noteModalCategory) noteModalCategory.value = noteObject.category || 'DailyNotes';

    document.querySelectorAll('.color-dot').forEach(dot => {
        if (dot.getAttribute('data-color') === noteObject.cardColor) dot.classList.add('active');
        else dot.classList.remove('active');
    });

    noteModalPinBtn.className = `modal-icon-btn ${noteObject.isPinned ? 'pinned' : ''}`;
    noteModalLockBtn.innerHTML = noteObject.isLocked ? `<i class="fa-solid fa-lock"></i>` : `<i class="fa-solid fa-lock-open"></i>`;
    document.getElementById('note-modal-timestamp').textContent = noteObject.timestamp ? new Date(noteObject.timestamp).toLocaleString() : '';

    renderModalAttachmentsViewPreview(noteObject);
    noteModalOverlay.classList.remove('hidden');
    adjustTextareaHeightAuto(noteModalTextarea);
}

function renderModalAttachmentsViewPreview(note) {
    noteModalAttachments.innerHTML = '';
    const imgRegex = /\[img:(.*?)\]/g;
    const codeRegex = /\[code:([\s\S]*?)\]/g;
    let matchItem;

    while ((matchItem = imgRegex.exec(note.content)) !== null) {
        const imgThumb = document.createElement('img');
        imgThumb.src = matchItem[1];
        imgThumb.className = 'attachment-thumb';
        imgThumb.addEventListener('click', () => launchGlobalImageLightbox(imgThumb.src));
        noteModalAttachments.appendChild(imgThumb);
    }

    const codeMatches = note.content.match(codeRegex);
    if (codeMatches) {
        codeMatches.forEach(codeBlockText => {
            const cleanCode = codeBlockText.replace('[code:', '').replace(']', '');
            const wrapper = document.createElement('div');
            wrapper.className = 'code-block-wrapper';
            wrapper.innerHTML = `<button class="copy-code-btn">Copy</button><code>${escapeHtml(cleanCode)}</code>`;
            wrapper.querySelector('.copy-code-btn').addEventListener('click', () => {
                navigator.clipboard.writeText(cleanCode);
                wrapper.querySelector('.copy-code-btn').textContent = "Copied!";
                setTimeout(() => { wrapper.querySelector('.copy-code-btn').textContent = "Copy"; }, 2000);
            });
            noteModalAttachments.appendChild(wrapper);
        });
    }
}

function adjustTextareaHeightAuto(textareaElement) {
    textareaElement.style.height = 'auto';
    textareaElement.style.height = textareaElement.scrollHeight + 'px';
}
noteModalTextarea.addEventListener('input', () => adjustTextareaHeightAuto(noteModalTextarea));

document.getElementById('note-attach-image-btn').addEventListener('click', () => document.getElementById('note-image-input').click());
document.getElementById('note-attach-code-btn').addEventListener('click', () => {
    const defaultSnippetCodePrompt = prompt("Insert code block lines here:");
    if (defaultSnippetCodePrompt) {
        noteModalTextarea.value += `\n[code:${defaultSnippetCodePrompt}]\n`;
        adjustTextareaHeightAuto(noteModalTextarea);
    }
});

document.getElementById('note-image-input').addEventListener('change', (e) => {
    const filesArray = Array.from(e.target.files);
    filesArray.forEach(file => {
        const fileReader = new FileReader();
        fileReader.onload = () => {
            noteModalTextarea.value += `\n[img:${fileReader.result}]\n`;
            const thumbImg = document.createElement('img');
            thumbImg.src = fileReader.result;
            thumbImg.className = 'attachment-thumb';
            noteModalAttachments.appendChild(thumbImg);
            adjustTextareaHeightAuto(noteModalTextarea);
        };
        fileReader.readAsDataURL(file);
    });
});

if (noteHighlightBtn) {
    noteHighlightBtn.addEventListener('click', () => {
        const textarea = noteModalTextarea;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        if (start !== end) {
            const selectedText = textarea.value.substring(start, end);
            const before = textarea.value.substring(0, start);
            const after = textarea.value.substring(end);
            textarea.value = before + `<mark>${selectedText}</mark>` + after;
            adjustTextareaHeightAuto(textarea);
        }
    });
}

if (noteEmojiBtn) {
    noteEmojiBtn.addEventListener('click', () => {
        emojiPickerPanel.classList.toggle('hidden');
        if (!emojiPickerPanel.classList.contains('hidden')) {
            const emojis = ['😊', '😂', '❤️', '🔥', '✅', '📌', '⭐', '🎯', '💡', '📅', '⏰', '📝', '🖊️', '📎'];
            emojiPickerPanel.innerHTML = emojis.map(e => `<span class="emoji-option" style="cursor:pointer;font-size:24px;padding:4px;">${e}</span>`).join('');
            emojiPickerPanel.querySelectorAll('.emoji-option').forEach(el => {
                el.addEventListener('click', () => {
                    noteModalTextarea.value += el.textContent;
                    adjustTextareaHeightAuto(noteModalTextarea);
                    emojiPickerPanel.classList.add('hidden');
                });
            });
        }
    });
}

document.querySelectorAll('.color-dot').forEach(dot => {
    dot.addEventListener('click', async () => {
        document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        if (currentEditingNote) {
            currentEditingNote.cardColor = dot.getAttribute('data-color');
            await routePersistNoteItem(currentEditingNote);
        }
    });
});

noteModalPinBtn.addEventListener('click', async () => {
    if (!currentEditingNote) return;
    currentEditingNote.isPinned = !currentEditingNote.isPinned;
    noteModalPinBtn.className = `modal-icon-btn ${currentEditingNote.isPinned ? 'pinned' : ''}`;
    await routePersistNoteItem(currentEditingNote);
});

noteModalLockBtn.addEventListener('click', () => {
    if (!currentEditingNote) return;
    if (!currentEditingNote.isLocked) {
        promptSecurityPinGatekeeper(async () => {
            currentEditingNote.isLocked = true;
            noteModalLockBtn.innerHTML = `<i class="fa-solid fa-lock"></i>`;
            await routePersistNoteItem(currentEditingNote);
        });
    } else {
        promptSecurityPinGatekeeper(async () => {
            currentEditingNote.isLocked = false;
            noteModalLockBtn.innerHTML = `<i class="fa-solid fa-lock-open"></i>`;
            await routePersistNoteItem(currentEditingNote);
        });
    }
});

noteModalSaveBtn.addEventListener('click', async () => {
    if (!currentEditingNote) return;
    currentEditingNote.title = noteModalTitle.value.trim();
    currentEditingNote.content = noteModalTextarea.value;
    currentEditingNote.timestamp = new Date().toISOString();
    if (noteModalCategory) currentEditingNote.category = noteModalCategory.value;
    await routePersistNoteItem(currentEditingNote);
    noteModalOverlay.classList.add('hidden');
    currentEditingNote = null;
});

noteModalCloseBtn.addEventListener('click', () => {
    noteModalOverlay.classList.add('hidden');
    currentEditingNote = null;
});

noteModalDeleteBtn.addEventListener('click', () => {
    if (!currentEditingNote) return;
    const cacheId = currentEditingNote.id;
    noteModalOverlay.classList.add('hidden');
    executeDestructiveItemRemoval(cacheId);
    currentEditingNote = null;
});

// ==========================================================================
// Add Note Forms
// ==========================================================================
document.querySelectorAll('.tab-content').forEach(sectionBlock => {
    const actionBtn = sectionBlock.querySelector('.add-btn');
    const inputField = sectionBlock.querySelector('.note-input');
    const assignedCategory = sectionBlock.getAttribute('data-category');
    if (!actionBtn || !inputField || assignedCategory === "University" || assignedCategory === "Books") return;

    const payloadGenerationHandler = async () => {
        const rawStringVal = inputField.value.trim();
        if (!rawStringVal) return;

        let targetExecutionCategory = assignedCategory;
        if (assignedCategory === "Tasks") {
            const selectedActivePaneSubtab = sectionBlock.querySelector('.task-subtab-btn.active');
            targetExecutionCategory = selectedActivePaneSubtab ? selectedActivePaneSubtab.getAttribute('data-tasktab') : "TasksDaily";
        }

        const freshNotePayloadItem = createStructuredNoteObject(rawStringVal, targetExecutionCategory);

        if (targetExecutionCategory.startsWith("Meetings")) {
            const meetingTimeValue = document.getElementById('meeting-time-input').value;
            const reminderOffsetMinutes = document.getElementById('meeting-reminder-select').value;
            freshNotePayloadItem.title = "Meeting Session Details";
            freshNotePayloadItem.content = `Time: ${meetingTimeValue || 'Unscheduled'} | Alert: ${reminderOffsetMinutes}m\nMinutes: ${rawStringVal}`;
        }

        await routePersistNoteItem(freshNotePayloadItem);
        inputField.value = '';
    };

    actionBtn.addEventListener('click', payloadGenerationHandler);
    inputField.addEventListener('keypress', (e) => { if (e.key === 'Enter') payloadGenerationHandler(); });
});

const customBookBtn = document.getElementById('custom-book-btn');
if (customBookBtn) {
    customBookBtn.addEventListener('click', async () => {
        const bookTitleString = document.getElementById('bk-title').value.trim();
        const chapterNumString = document.getElementById('bk-chapter').value.trim();
        const pageNumString = document.getElementById('bk-page').value.trim();
        if (!bookTitleString) return;

        let compiledBookMarkdown = `Book: ${bookTitleString}`;
        if (chapterNumString) compiledBookMarkdown += ` | Chapter: ${chapterNumString}`;
        if (pageNumString) compiledBookMarkdown += ` | Page: ${pageNumString}`;

        const bookItemPayload = createStructuredNoteObject(compiledBookMarkdown, "Books", bookTitleString);
        await routePersistNoteItem(bookItemPayload);

        document.getElementById('bk-title').value = '';
        document.getElementById('bk-chapter').value = '';
        document.getElementById('bk-page').value = '';
    });
}

// ==========================================================================
// University
// ==========================================================================
const uniSubjectsListContainer = document.getElementById('uni-subjects-list');
const uniSubjectInput = document.getElementById('uni-subject-input');
const uniAddSubjectBtn = document.getElementById('uni-add-subject-btn');
const uniBackBtn = document.getElementById('uni-back-btn');
const uniCurrentSubjectTitle = document.getElementById('uni-current-subject-title');
const uniSubjectsViewFrame = document.getElementById('uni-subjects-view');
const uniSubjectNotesViewFrame = document.getElementById('uni-subject-notes-view');

function renderUniversitySubjectsView() {
    if (!uniSubjectsListContainer) return;
    uniSubjectsListContainer.innerHTML = '';

    let evaluatedSubjectsArraySet = new Set();
    appNotesState.forEach(note => {
        if (note.category.startsWith("University_Sub_")) {
            evaluatedSubjectsArraySet.add(note.category.replace("University_Sub_", ""));
        }
    });

    if (evaluatedSubjectsArraySet.size === 0) {
        evaluatedSubjectsArraySet.add("Logic Design");
        evaluatedSubjectsArraySet.add("Computer Architecture");
        evaluatedSubjectsArraySet.add("Discrete Mathematics");
    }

    evaluatedSubjectsArraySet.forEach(subjectName => {
        const subLiNode = document.createElement('li');
        subLiNode.innerHTML = `<i class="fa-regular fa-folder-open"></i> <p>${escapeHtml(subjectName)}</p>`;
        subLiNode.addEventListener('click', () => launchUniversitySubjectDetailView(subjectName));
        uniSubjectsListContainer.appendChild(subLiNode);
    });
}

if (uniAddSubjectBtn && uniSubjectInput) {
    uniAddSubjectBtn.addEventListener('click', () => {
        const inputSubjectNameVal = uniSubjectInput.value.trim();
        if (!inputSubjectNameVal) return;
        launchUniversitySubjectDetailView(inputSubjectNameVal);
        uniSubjectInput.value = '';
    });
}

function launchUniversitySubjectDetailView(subjectTitleKey) {
    uniSubjectsViewFrame.classList.add('hidden');
    uniSubjectNotesViewFrame.classList.remove('hidden');
    uniBackBtn.classList.remove('hidden');
    uniCurrentSubjectTitle.classList.remove('hidden');
    uniCurrentSubjectTitle.textContent = subjectTitleKey;

    const inputActionAreaBlock = uniSubjectNotesViewFrame.querySelector('.add-btn');
    const inputsFieldAreaBlock = uniSubjectNotesViewFrame.querySelector('.note-input');

    const clonedActionBtn = inputActionAreaBlock.cloneNode(true);
    inputActionAreaBlock.parentNode.replaceChild(clonedActionBtn, inputActionAreaBlock);

    const structuralAdditionExecutionHandler = async () => {
        const textVal = inputsFieldAreaBlock.value.trim();
        if (!textVal) return;
        const subNoteObj = createStructuredNoteObject(textVal, `University_Sub_${subjectTitleKey}`);
        await routePersistNoteItem(subNoteObj);
        inputsFieldAreaBlock.value = '';
        launchUniversitySubjectDetailView(subjectTitleKey);
    };

    clonedActionBtn.addEventListener('click', structuralAdditionExecutionHandler);

    const notesContainerElement = document.getElementById('uni-subject-notes-list');
    notesContainerElement.innerHTML = '';
    appNotesState.filter(n => n.category === `University_Sub_${subjectTitleKey}`).forEach(noteItem => {
        notesContainerElement.appendChild(buildNoteCardElementDOM(noteItem));
    });
    attachRuntimeCardNodeListeners();
}

if (uniBackBtn) {
    uniBackBtn.addEventListener('click', () => {
        uniSubjectsViewFrame.classList.remove('hidden');
        uniSubjectNotesViewFrame.classList.add('hidden');
        uniBackBtn.classList.add('hidden');
        uniCurrentSubjectTitle.classList.add('hidden');
        renderUniversitySubjectsView();
    });
}

// ==========================================================================
// Task Subtabs
// ==========================================================================
document.querySelectorAll('.task-subtab-btn').forEach(subtabButton => {
    subtabButton.addEventListener('click', () => {
        const parentSection = subtabButton.closest('#tasks');
        parentSection.querySelectorAll('.task-subtab-btn').forEach(btn => btn.classList.remove('active'));
        parentSection.querySelectorAll('.task-pane').forEach(pane => pane.classList.remove('active'));
        subtabButton.classList.add('active');
        const targetPaneNode = document.getElementById(`pane-${subtabButton.getAttribute('data-tasktab')}`);
        if (targetPaneNode) targetPaneNode.classList.add('active');
    });
});

// ==========================================================================
// Pomodoro Timer
// ==========================================================================
let timerCountdownIntervalToken = null;
const timerDisplaySpan = document.getElementById('timer-display');
const timerMinutesInput = document.getElementById('timer-minutes');
const timerStartBtn = document.getElementById('timer-start-btn');
const timerStopBtn = document.getElementById('timer-stop-btn');

if (timerStartBtn) {
    timerStartBtn.addEventListener('click', () => {
        const inputMinutesVal = parseInt(timerMinutesInput.value);
        if (isNaN(inputMinutesVal) || inputMinutesVal <= 0) return;
        let totalRemainingSecondsCount = inputMinutesVal * 60;
        timerMinutesInput.classList.add('hidden');
        timerStartBtn.classList.add('hidden');
        timerStopBtn.classList.remove('hidden');
        clearInterval(timerCountdownIntervalToken);
        timerCountdownIntervalToken = setInterval(() => {
            totalRemainingSecondsCount--;
            const m = Math.floor(totalRemainingSecondsCount / 60);
            const s = totalRemainingSecondsCount % 60;
            timerDisplaySpan.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            if (totalRemainingSecondsCount <= 0) {
                clearInterval(timerCountdownIntervalToken);
                alert("Study session concluded! Time to rest.");
                resetPomodoroTimerUIState();
            }
        }, 1000);
    });
}

if (timerStopBtn) {
    timerStopBtn.addEventListener('click', () => {
        clearInterval(timerCountdownIntervalToken);
        resetPomodoroTimerUIState();
    });
}

function resetPomodoroTimerUIState() {
    timerDisplaySpan.textContent = "00:00";
    timerMinutesInput.classList.remove('hidden');
    timerStartBtn.classList.remove('hidden');
    timerStopBtn.classList.add('hidden');
}

// ==========================================================================
// Delete with Undo — Direct Firebase
// ==========================================================================
async function executeDestructiveItemRemoval(targetId) {
    const currentUid = currentUser ? currentUser.uid : 'guest';
    lastDeletedItem = appNotesState.find(n => String(n.id) === String(targetId));
    if (!lastDeletedItem) return;

    appNotesState = appNotesState.filter(n => String(n.id) !== String(targetId));
    localStorage.setItem(`cached_notes_${currentUid}`, JSON.stringify(appNotesState));
    renderItemsToUI(appNotesState);

    undoToastMsg.textContent = "Note removed successfully";
    undoToast.classList.remove('hidden');

    clearTimeout(deleteTimeoutToken);
    deleteTimeoutToken = setTimeout(async () => {
        undoToast.classList.add('hidden');
        if (navigator.onLine && currentUid !== 'guest' && !String(targetId).startsWith("offline_")) {
            try {
                await remove(ref(db, `users/${currentUid}/items/${targetId}`));
            } catch (err) {
                stageOfflineRemovalQueue(targetId, currentUid);
            }
        } else {
            stageOfflineRemovalQueue(targetId, currentUid);
        }
        lastDeletedItem = null;
    }, 6000);
}

if (undoToastBtn) {
    undoToastBtn.addEventListener('click', () => {
        if (!lastDeletedItem) return;
        const currentUid = currentUser ? currentUser.uid : 'guest';
        clearTimeout(deleteTimeoutToken);
        appNotesState.push(lastDeletedItem);
        localStorage.setItem(`cached_notes_${currentUid}`, JSON.stringify(appNotesState));
        renderItemsToUI(appNotesState);
        undoToast.classList.add('hidden');
        lastDeletedItem = null;
    });
}

function stageOfflineRemovalQueue(id, uid) {
    const remQueueKey = `offline_delete_queue_${uid}`;
    let deleteQueue = JSON.parse(localStorage.getItem(remQueueKey) || "[]");
    if (!String(id).startsWith("offline_")) {
        deleteQueue.push(id);
        localStorage.setItem(remQueueKey, JSON.stringify(deleteQueue));
    }
}

// ==========================================================================
// Drawing Canvas
// ==========================================================================
if (canvas && ctx) {
    ctx.lineWidth = penSizeRange.value;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = penColorPicker.value;

    document.querySelectorAll('[data-paper]').forEach(paperSwatch => {
        paperSwatch.addEventListener('click', () => {
            canvas.style.backgroundColor = paperSwatch.getAttribute('data-paper');
        });
    });

    penColorPicker.addEventListener('input', (e) => {
        if (currentSelectedTool === 'pen') ctx.strokeStyle = e.target.value;
    });
    penSizeRange.addEventListener('input', (e) => { ctx.lineWidth = e.target.value; });

    eraserBtn.addEventListener('click', () => { currentSelectedTool = 'eraser'; });
    penToolBtn.addEventListener('click', () => { currentSelectedTool = 'pen'; ctx.strokeStyle = penColorPicker.value; });
    rectToolBtn.addEventListener('click', () => { currentSelectedTool = 'rect'; });
    circleToolBtn.addEventListener('click', () => { currentSelectedTool = 'circle'; });
    straightLineToggle.addEventListener('click', () => {
        isSnapToLineActive = !isSnapToLineActive;
        straightLineToggle.classList.toggle('active', isSnapToLineActive);
    });

    clearDrawBtn.addEventListener('click', () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (canvasBackgroundUnderlay) ctx.drawImage(canvasBackgroundUnderlay, 0, 0, canvas.width, canvas.height);
        captureCanvasSnapshotHistory();
    });

    imageUnderlayBtn.addEventListener('click', () => drawingImageInput.click());
    drawingImageInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                canvasBackgroundUnderlay = img;
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                captureCanvasSnapshotHistory();
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });

    canvas.addEventListener('mousedown', (e) => {
        isDrawingActive = true;
        const rect = canvas.getBoundingClientRect();
        startX = e.clientX - rect.left;
        startY = e.clientY - rect.top;
        canvasSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
        ctx.beginPath();
        ctx.moveTo(startX, startY);
    });

    canvas.addEventListener('mousemove', (e) => {
        if (!isDrawingActive) return;
        const rect = canvas.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;

        if (currentSelectedTool === 'pen' || currentSelectedTool === 'eraser') {
            ctx.putImageData(canvasSnapshot, 0, 0);
            if (currentSelectedTool === 'eraser') ctx.strokeStyle = canvas.style.backgroundColor || '#ffffff';
            if (isSnapToLineActive) {
                ctx.lineTo(currentX, currentY);
            } else {
                ctx.lineTo(currentX, currentY);
                ctx.stroke();
                canvasSnapshot = ctx.getImageData(0, 0, canvas.width, canvas.height);
                return;
            }
            ctx.stroke();
        } else if (currentSelectedTool === 'rect') {
            ctx.putImageData(canvasSnapshot, 0, 0);
            ctx.strokeRect(startX, startY, currentX - startX, currentY - startY);
        } else if (currentSelectedTool === 'circle') {
            ctx.putImageData(canvasSnapshot, 0, 0);
            const radius = Math.sqrt(Math.pow(currentX - startX, 2) + Math.pow(currentY - startY, 2));
            ctx.beginPath();
            ctx.arc(startX, startY, radius, 0, 2 * Math.PI);
            ctx.stroke();
        }
    });

    canvas.addEventListener('mouseup', () => {
        if (!isDrawingActive) return;
        isDrawingActive = false;
        captureCanvasSnapshotHistory();
    });

    function captureCanvasSnapshotHistory() {
        if (drawingHistory.length > 25) drawingHistory.shift();
        drawingHistory.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    }

    undoDrawBtn.addEventListener('click', () => {
        if (drawingHistory.length > 1) {
            drawingHistory.pop();
            ctx.putImageData(drawingHistory[drawingHistory.length - 1], 0, 0);
        } else if (drawingHistory.length === 1) {
            drawingHistory.pop();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    });

    saveDrawingBtn.addEventListener('click', () => {
        const exportedBase64ImageString = canvas.toDataURL();
        const associatedNoteText = drawingNotesInput.value.trim();
        const galleryItemLi = document.createElement('li');
        galleryItemLi.innerHTML = `<img src="${exportedBase64ImageString}" alt="sketch"><span>Draw #${drawingHistory.length || 1}</span>`;
        galleryItemLi.querySelector('img').addEventListener('click', () => launchGlobalImageLightbox(exportedBase64ImageString));
        drawingGalleryList.appendChild(galleryItemLi);
        const drawingsBackupNoteObj = createStructuredNoteObject(`[img:${exportedBase64ImageString}]\nNotes: ${associatedNoteText || 'None'}`, "Drawing", "Canvas Drawing");
        routePersistNoteItem(drawingsBackupNoteObj);
        drawingNotesInput.value = '';
    });
}

// ==========================================================================
// Image Lightbox
// ==========================================================================
function launchGlobalImageLightbox(imageSrcPath) {
    const lightboxOverlay = document.getElementById('image-lightbox');
    const lightboxImgNode = document.getElementById('image-lightbox-img');
    if (lightboxOverlay && lightboxImgNode) {
        lightboxImgNode.src = imageSrcPath;
        lightboxOverlay.classList.remove('hidden');
    }
}
const lightboxCloseBtnElement = document.getElementById('image-lightbox-close');
if (lightboxCloseBtnElement) {
    lightboxCloseBtnElement.addEventListener('click', () => {
        document.getElementById('image-lightbox').classList.add('hidden');
    });
}

// ==========================================================================
// Helpers
// ==========================================================================
function escapeHtml(text) {
    if (!text) return "";
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

window.addEventListener('online', synchronizeDashboardData);