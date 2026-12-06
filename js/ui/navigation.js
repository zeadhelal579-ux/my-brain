/**
 * Global navigation: sidebar tabs, mobile drawer, header date stepping,
 * search bar, focus mode, triple-Tab quick capture, generic add forms, backup & lightbox.
 */
import {
    setSearchQuery,
    setActiveTabId
} from '../core/state.js';
import {
    createNoteObject,
    saveNote,
    exportBackupJson,
    importBackupJson
} from '../data/notes-repository.js';
import { promptChangePin, promptSecurityPinGatekeeper } from '../security/pin.js';
import { showToast } from '../core/toast.js';

const DATE_FORMAT_OPTIONS = { weekday: 'long', month: 'short', day: 'numeric' };
const GENERIC_NOTE_CATEGORIES = new Set([
    'DailyNotes',
    'Moments',
    'Projects',
    'Ideas',
    'Courses',
    'Personal'
]);

/** Initialize sidebar navigation, header tools, quick-capture, and generic note inputs. */
export function initNavigation() {
    // 1. Date header + prev/next/calendar/today
    const dateTitle = document.getElementById('current-date-title');
    const calendarBtn = document.getElementById('calendar-btn');
    const datePicker = document.getElementById('date-picker');
    const prevDayBtn = document.getElementById('prev-day-btn');
    const nextDayBtn = document.getElementById('next-day-btn');
    let displayedDate = new Date();

    const updateDisplayedDate = (dateObj) => {
        displayedDate = new Date(dateObj);
        if (dateTitle) {
            dateTitle.textContent = displayedDate.toLocaleDateString('en-US', DATE_FORMAT_OPTIONS);
        }
        if (datePicker) {
            datePicker.value = displayedDate.toISOString().slice(0, 10);
        }
    };
    updateDisplayedDate(displayedDate);

    prevDayBtn?.addEventListener('click', () => {
        const prev = new Date(displayedDate);
        prev.setDate(prev.getDate() - 1);
        updateDisplayedDate(prev);
    });

    nextDayBtn?.addEventListener('click', () => {
        const next = new Date(displayedDate);
        next.setDate(next.getDate() + 1);
        updateDisplayedDate(next);
    });

    dateTitle?.addEventListener('click', () => {
        updateDisplayedDate(new Date());
        showToast('Jumped to Today', 'info', 1500);
    });

    calendarBtn?.addEventListener('click', () => {
        if (!datePicker) return;
        if (typeof datePicker.showPicker === 'function') datePicker.showPicker();
        else { datePicker.focus(); datePicker.click(); }
    });

    datePicker?.addEventListener('change', (e) => {
        if (e.target.value) {
            updateDisplayedDate(new Date(e.target.value + 'T12:00:00'));
        }
    });

    // 2. Focus mode & mobile sidebar drawer
    const focusBtn = document.getElementById('focus-btn');
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');

    focusBtn?.addEventListener('click', () => {
        document.body.classList.toggle('focus-mode');
        focusBtn.classList.toggle('active', document.body.classList.contains('focus-mode'));
    });

    const closeMobileSidebar = () => document.body.classList.remove('sidebar-open');
    mobileMenuBtn?.addEventListener('click', () => document.body.classList.add('sidebar-open'));
    sidebarCloseBtn?.addEventListener('click', closeMobileSidebar);
    sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

    // 3. Sidebar tabs + active section header title
    const navLinks = document.querySelectorAll('.nav-links li');
    const tabContents = document.querySelectorAll('.tab-content');
    const sectionTitleEl = document.getElementById('header-section-title');

    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            const targetId = link.getAttribute('data-target');
            if (!targetId) return;

            navLinks.forEach(nl => nl.classList.remove('active'));
            tabContents.forEach(tc => tc.classList.remove('active'));

            link.classList.add('active');
            document.getElementById(targetId)?.classList.add('active');
            const labelText = link.querySelector('.nav-label')?.textContent?.trim();
            if (sectionTitleEl && labelText) {
                sectionTitleEl.textContent = labelText;
            }
            setActiveTabId(targetId);
            closeMobileSidebar();
        });
    });

    // 4. Global search (Ctrl/Cmd+K + header button)
    const searchContainer = document.getElementById('search-container');
    const globalSearch = document.getElementById('global-search');
    const headerSearchBtn = document.getElementById('header-search-btn');
    const searchClearBtn = document.getElementById('search-clear-btn');

    const toggleSearchBar = () => {
        if (!searchContainer) return;
        searchContainer.classList.toggle('hidden');
        headerSearchBtn?.classList.toggle('active', !searchContainer.classList.contains('hidden'));
        if (!searchContainer.classList.contains('hidden')) {
            globalSearch?.focus();
        }
    };

    headerSearchBtn?.addEventListener('click', toggleSearchBar);
    globalSearch?.addEventListener('input', (e) => {
        setSearchQuery(e.target.value);
    });
    searchClearBtn?.addEventListener('click', () => {
        if (globalSearch) globalSearch.value = '';
        setSearchQuery('');
        searchContainer?.classList.add('hidden');
        headerSearchBtn?.classList.remove('active');
    });

    // 5. Quick capture bar (triple-Tab)
    const quickBar = document.getElementById('quick-capture-bar');
    const quickInput = document.getElementById('quick-capture-input');
    const quickClose = document.getElementById('quick-capture-close');
    let tabCount = 0;
    let tabTimer = null;

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            toggleSearchBar();
        }
        if (e.key === 'Tab') {
            tabCount++;
            clearTimeout(tabTimer);
            tabTimer = setTimeout(() => { tabCount = 0; }, 600);
            if (tabCount === 3) {
                e.preventDefault();
                tabCount = 0;
                quickBar?.classList.remove('hidden');
                quickInput?.focus();
            }
        }
    });

    quickInput?.addEventListener('keydown', async (e) => {
        if (e.key === 'Escape') {
            quickBar?.classList.add('hidden');
            quickInput.value = '';
        } else if (e.key === 'Enter') {
            const text = quickInput.value.trim();
            if (!text) return;
            await saveNote(createNoteObject(text, 'Moments', 'Quick Moment'));
            quickInput.value = '';
            quickBar?.classList.add('hidden');
            showToast('Captured to Moments', 'info', 2000);
        }
    });

    quickClose?.addEventListener('click', () => {
        quickBar?.classList.add('hidden');
        if (quickInput) quickInput.value = '';
    });

    // 6. Generic note add forms
    document.querySelectorAll('.tab-content').forEach(section => {
        const category = section.getAttribute('data-category');
        if (!GENERIC_NOTE_CATEGORIES.has(category)) return;

        const addBtn = section.querySelector('.add-btn');
        const input = section.querySelector('.note-input');
        if (!addBtn || !input) return;

        const submit = async () => {
            const text = input.value.trim();
            if (!text) return;
            await saveNote(createNoteObject(text, category));
            input.value = '';
        };

        addBtn.addEventListener('click', submit);
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') submit();
        });
    });

    // 7. Backup export/import & Change PIN
    const exportBtn = document.getElementById('export-backup-btn');
    const importBtn = document.getElementById('import-backup-btn');
    const importInput = document.getElementById('import-backup-input');
    const changePinBtn = document.getElementById('change-pin-btn');
    const lockAppBtn = document.getElementById('lock-app-btn');

    exportBtn?.addEventListener('click', exportBackupJson);
    importBtn?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (file) await importBackupJson(file);
        e.target.value = '';
    });
    changePinBtn?.addEventListener('click', promptChangePin);
    lockAppBtn?.addEventListener('click', () => promptSecurityPinGatekeeper(() => {}, true));

    // 8. Image lightbox close handlers
    const lightbox = document.getElementById('image-lightbox');
    const lightboxClose = document.getElementById('image-lightbox-close');
    lightboxClose?.addEventListener('click', () => lightbox?.classList.add('hidden'));
    lightbox?.addEventListener('click', (e) => {
        if (e.target === lightbox) lightbox.classList.add('hidden');
    });
}
