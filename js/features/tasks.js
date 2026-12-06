/**
 * Tasks feature: Daily/Weekly/Monthly subtabs, live task counters,
 * task creation forms, and Pomodoro study timer with completion chime.
 */
import { getNotes, subscribeState } from '../core/state.js';
import { createNoteObject, saveNote } from '../data/notes-repository.js';
import { showToast } from '../core/toast.js';

let timerInterval = null;

function playStudyCompleteChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
    } catch {
        // Ignore audio errors if blocked by browser autoplay policy
    }
}

function updateTaskCounters() {
    const notes = getNotes();
    ['TasksDaily', 'TasksWeekly', 'TasksMonthly'].forEach(cat => {
        const badge = document.querySelector(`.task-count-badge[data-count-for="${cat}"]`);
        if (!badge) return;
        const items = notes.filter(n => n.category === cat);
        const remaining = items.filter(n => !n.isCompleted).length;
        badge.textContent = items.length ? `${remaining}/${items.length}` : '0';
    });
}

/** Initialize task subtabs, task pane inputs, and Pomodoro timer. */
export function initTasks() {
    document.querySelectorAll('.task-subtab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tasksSection = btn.closest('#tasks');
            if (!tasksSection) return;
            tasksSection.querySelectorAll('.task-subtab-btn').forEach(b => b.classList.remove('active'));
            tasksSection.querySelectorAll('.task-pane').forEach(p => p.classList.remove('active'));

            btn.classList.add('active');
            const targetPane = document.getElementById(`pane-${btn.getAttribute('data-tasktab')}`);
            targetPane?.classList.add('active');
        });
    });

    // Wire each task pane's own input and add button
    document.querySelectorAll('.task-pane[data-category]').forEach(pane => {
        const category = pane.getAttribute('data-category');
        const input = pane.querySelector('.note-input');
        const addBtn = pane.querySelector('.add-btn');
        if (!input || !addBtn || !category) return;

        const submitTask = async () => {
            const text = input.value.trim();
            if (!text) return;
            await saveNote(createNoteObject(text, category));
            input.value = '';
        };

        addBtn.addEventListener('click', submitTask);
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') submitTask();
        });
    });

    // Pomodoro Timer
    const displayEl = document.getElementById('timer-display');
    const minutesInput = document.getElementById('timer-minutes');
    const startBtn = document.getElementById('timer-start-btn');
    const stopBtn = document.getElementById('timer-stop-btn');

    document.querySelectorAll('.timer-preset-btn').forEach(presetBtn => {
        presetBtn.addEventListener('click', () => {
            const mins = presetBtn.getAttribute('data-minutes');
            if (minutesInput && mins) {
                minutesInput.value = mins;
            }
        });
    });

    const resetTimerUI = () => {
        if (displayEl) displayEl.textContent = '00:00';
        minutesInput?.classList.remove('hidden');
        startBtn?.classList.remove('hidden');
        stopBtn?.classList.add('hidden');
    };

    startBtn?.addEventListener('click', () => {
        const mins = parseInt(minutesInput?.value || '', 10);
        if (isNaN(mins) || mins <= 0 || mins > 180) {
            showToast('Enter study minutes between 1 and 180.', 'warning', 2500);
            return;
        }
        let remainingSeconds = mins * 60;
        minutesInput?.classList.add('hidden');
        startBtn.classList.add('hidden');
        stopBtn?.classList.remove('hidden');

        clearInterval(timerInterval);
        const renderClock = () => {
            const m = Math.floor(remainingSeconds / 60);
            const s = remainingSeconds % 60;
            if (displayEl) displayEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        };
        renderClock();

        timerInterval = setInterval(() => {
            remainingSeconds--;
            renderClock();
            if (remainingSeconds <= 0) {
                clearInterval(timerInterval);
                playStudyCompleteChime();
                showToast('Study session complete! Time to rest.', 'info', 6000);
                if ('Notification' in window && Notification.permission === 'granted') {
                    new Notification('My Brain — Study Timer', { body: 'Study session complete! Time to rest.' });
                }
                resetTimerUI();
            }
        }, 1000);
    });

    stopBtn?.addEventListener('click', () => {
        clearInterval(timerInterval);
        resetTimerUI();
    });

    subscribeState((_, reason) => {
        if (['notes', 'auth'].includes(reason)) {
            updateTaskCounters();
        }
    });
    updateTaskCounters();
}
