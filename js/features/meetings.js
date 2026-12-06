/**
 * Meetings feature: structured meeting scheduling and 20-second reminder alerts
 * via Browser Notifications with in-app toast fallback.
 */
import { getNotes } from '../core/state.js';
import { createNoteObject, saveNote } from '../data/notes-repository.js';
import { showToast } from '../core/toast.js';

let reminderInterval = null;

async function requestNotificationPermissionIfNeeded() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
        try {
            await Notification.requestPermission();
        } catch {
            // Ignore permission prompt errors
        }
    }
}

async function checkDueMeetingReminders() {
    const now = Date.now();
    const meetings = getNotes().filter(
        n => n.category === 'Meetings' && n.meetingTime && !n.reminderFired && Number(n.reminderMinutes) > 0
    );

    for (const meeting of meetings) {
        const meetingMs = new Date(meeting.meetingTime).getTime();
        if (isNaN(meetingMs)) continue;

        const reminderOffsetMs = Number(meeting.reminderMinutes) * 60 * 1000;
        const triggerAt = meetingMs - reminderOffsetMs;

        // Fire if we are within the reminder window (and not more than 2 hours overdue)
        if (now >= triggerAt && now <= meetingMs + 2 * 60 * 60 * 1000) {
            meeting.reminderFired = true;
            await saveNote(meeting);

            const bodyText = `Meeting "${meeting.title}" starts at ${new Date(meeting.meetingTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
            showToast(bodyText, 'warning', 8000);

            if ('Notification' in window && Notification.permission === 'granted') {
                new Notification('My Brain — Meeting Reminder', { body: bodyText });
            }
        }
    }
}

/** Initialize the Meetings form and background reminder scheduler. */
export function initMeetings() {
    const section = document.getElementById('meetings');
    if (!section) return;

    const noteInput = section.querySelector('.note-input');
    const timeInput = document.getElementById('meeting-time-input');
    const reminderSelect = document.getElementById('meeting-reminder-select');
    const addBtn = section.querySelector('.add-btn');

    const submitMeeting = async () => {
        const text = (noteInput?.value || '').trim();
        if (!text) return;

        const meetingTimeVal = timeInput?.value || '';
        const reminderMinutes = parseInt(reminderSelect?.value || '0', 10) || 0;

        if (meetingTimeVal && reminderMinutes > 0) {
            await requestNotificationPermissionIfNeeded();
        }

        const formattedTime = meetingTimeVal
            ? new Date(meetingTimeVal).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : 'Unscheduled';

        const content = `Time: ${formattedTime} | Alert: ${reminderMinutes}m\nMinutes: ${text}`;
        const note = createNoteObject(content, 'Meetings', text.slice(0, 40) || 'Meeting Session', {
            meetingTime: meetingTimeVal || null,
            reminderMinutes,
            reminderFired: false
        });

        await saveNote(note);
        if (noteInput) noteInput.value = '';
    };

    addBtn?.addEventListener('click', submitMeeting);
    noteInput?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') submitMeeting();
    });

    clearInterval(reminderInterval);
    reminderInterval = setInterval(checkDueMeetingReminders, 20000);
    setTimeout(checkDueMeetingReminders, 3000);
}
