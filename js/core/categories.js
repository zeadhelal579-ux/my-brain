/**
 * Central registry for all app categories, labels, and category helpers.
 */

export const UNIVERSITY_PREFIX = 'University_Sub_';

export const CATEGORY_DEFINITIONS = [
    { id: 'DailyNotes', tabId: 'daily-notes', label: 'Daily Notes', icon: 'fa-solid fa-pen-nib', moveable: true },
    { id: 'Moments', tabId: 'moments', label: 'Moments', icon: 'fa-solid fa-bolt', moveable: true },
    { id: 'AllNotes', tabId: 'all-notes', label: 'All Notes', icon: 'fa-regular fa-file-lines', moveable: false, virtual: true },
    { id: 'TasksDaily', tabId: 'tasks', label: 'Daily Tasks', icon: 'fa-regular fa-circle-check', moveable: true, isTask: true },
    { id: 'TasksWeekly', tabId: 'tasks', label: 'Weekly Tasks', icon: 'fa-regular fa-circle-check', moveable: true, isTask: true },
    { id: 'TasksMonthly', tabId: 'tasks', label: 'Monthly Tasks', icon: 'fa-regular fa-circle-check', moveable: true, isTask: true },
    { id: 'Projects', tabId: 'projects', label: 'Projects', icon: 'fa-regular fa-folder', moveable: true },
    { id: 'University', tabId: 'university', label: 'University', icon: 'fa-solid fa-graduation-cap', moveable: false },
    { id: 'Ideas', tabId: 'ideas', label: 'Ideas', icon: 'fa-regular fa-lightbulb', moveable: true },
    { id: 'Meetings', tabId: 'meetings', label: 'Meetings', icon: 'fa-regular fa-calendar-check', moveable: true },
    { id: 'Courses', tabId: 'courses', label: 'Courses', icon: 'fa-solid fa-laptop-code', moveable: true },
    { id: 'Books', tabId: 'books', label: 'Books', icon: 'fa-solid fa-book', moveable: true },
    { id: 'Personal', tabId: 'personal', label: 'Personal', icon: 'fa-solid fa-book-bookmark', moveable: true },
    { id: 'Drawing', tabId: 'drawing', label: 'Drawing', icon: 'fa-solid fa-paintbrush', moveable: true }
];

/** Return true if a category belongs to Tasks (Daily/Weekly/Monthly). */
export function isTaskCategory(category) {
    return typeof category === 'string' && category.startsWith('Tasks');
}

/** Return true if a category belongs to a University subject. */
export function isUniversityCategory(category) {
    return typeof category === 'string' && category.startsWith(UNIVERSITY_PREFIX);
}

/** Extract the subject name from a University_Sub_<name> category string. */
export function getUniversitySubjectName(category) {
    return isUniversityCategory(category) ? category.slice(UNIVERSITY_PREFIX.length) : '';
}

/** Build a University category string from a subject name. */
export function buildUniversityCategory(subjectName) {
    return `${UNIVERSITY_PREFIX}${subjectName.trim()}`;
}

/** Get a human-readable label for any category including University subjects. */
export function getCategoryLabel(category) {
    if (isUniversityCategory(category)) {
        return `Uni: ${getUniversitySubjectName(category)}`;
    }
    const found = CATEGORY_DEFINITIONS.find(c => c.id === category);
    return found ? found.label : category;
}

/** Return all static categories that notes can be moved into via the modal. */
export function getMoveableCategories() {
    return CATEGORY_DEFINITIONS.filter(c => c.moveable);
}
