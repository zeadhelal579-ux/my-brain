/**
 * SHA-256 PIN Gatekeeper: in-app setup, legacy plaintext migration,
 * physical keyboard input, 5-attempt lockout, and change-PIN flow.
 */
import { showToast } from '../core/toast.js';

const PIN_HASH_KEY = 'system_security_pin_hash';
const LEGACY_PIN_KEY = 'system_security_pin';
const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 15;

let currentMode = 'verify'; // 'verify' | 'setup-first' | 'setup-confirm'
let pendingSetupPin = '';
let enteredDigits = [];
let onSuccessCallback = null;
let isRequiredGate = false;
let failedAttempts = 0;
let lockoutUntil = 0;
let lockoutInterval = null;

/** Compute SHA-256 hex digest of a 4-digit PIN string. */
async function hashPin(pin) {
    const encoder = new TextEncoder();
    const buffer = await crypto.subtle.digest('SHA-256', encoder.encode(`my-brain:${pin}`));
    return Array.from(new Uint8Array(buffer))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

/** Migrate any legacy plaintext PIN stored in localStorage to SHA-256. */
async function migrateLegacyPinIfNeeded() {
    const legacy = localStorage.getItem(LEGACY_PIN_KEY);
    if (legacy && /^\d{4}$/.test(legacy.trim())) {
        const hashed = await hashPin(legacy.trim());
        localStorage.setItem(PIN_HASH_KEY, hashed);
    }
    if (legacy !== null) {
        localStorage.removeItem(LEGACY_PIN_KEY);
    }
}

function getElements() {
    return {
        overlay: document.getElementById('pin-modal-overlay'),
        title: document.getElementById('pin-modal-title'),
        subtitle: document.getElementById('pin-modal-subtitle'),
        dotsContainer: document.getElementById('pin-dots'),
        errorMsg: document.getElementById('pin-error-msg'),
        cancelBtn: document.getElementById('pin-cancel-btn'),
        backspaceBtn: document.getElementById('pin-backspace-btn')
    };
}

function updateDots() {
    const { dotsContainer } = getElements();
    if (!dotsContainer) return;
    dotsContainer.querySelectorAll('.pin-dot').forEach((dot, idx) => {
        dot.classList.toggle('filled', idx < enteredDigits.length);
    });
}

function setModalLabels(titleText, subtitleText, errorText = '') {
    const { title, subtitle, errorMsg } = getElements();
    if (title) title.textContent = titleText;
    if (subtitle) subtitle.textContent = subtitleText;
    if (errorMsg) {
        errorMsg.textContent = errorText;
        errorMsg.classList.toggle('hidden', !errorText);
    }
}

function startLockoutCountdown() {
    clearInterval(lockoutInterval);
    lockoutUntil = Date.now() + LOCKOUT_SECONDS * 1000;
    const tick = () => {
        const remaining = Math.ceil((lockoutUntil - Date.now()) / 1000);
        if (remaining <= 0) {
            clearInterval(lockoutInterval);
            lockoutUntil = 0;
            failedAttempts = 0;
            setModalLabels('Enter PIN', 'Unlock to continue', '');
        } else {
            setModalLabels('PIN Locked', 'Too many failed attempts', `Try again in ${remaining}s`);
        }
    };
    tick();
    lockoutInterval = setInterval(tick, 500);
}

async function handleFourDigitsCompleted() {
    const code = enteredDigits.join('');
    enteredDigits = [];
    updateDots();

    if (currentMode === 'setup-first') {
        pendingSetupPin = code;
        currentMode = 'setup-confirm';
        setModalLabels('Confirm PIN', 'Re-enter your 4-digit PIN');
        return;
    }

    if (currentMode === 'setup-confirm') {
        if (code !== pendingSetupPin) {
            pendingSetupPin = '';
            currentMode = 'setup-first';
            setModalLabels('Create PIN', 'Choose a 4-digit security PIN', 'PINs did not match. Try again.');
            return;
        }
        const hashed = await hashPin(code);
        localStorage.setItem(PIN_HASH_KEY, hashed);
        pendingSetupPin = '';
        closePinModal();
        showToast('Security PIN saved', 'info');
        const cb = onSuccessCallback;
        onSuccessCallback = null;
        if (typeof cb === 'function') cb();
        return;
    }

    // Verify mode
    const storedHash = localStorage.getItem(PIN_HASH_KEY);
    const inputHash = await hashPin(code);
    if (inputHash === storedHash) {
        failedAttempts = 0;
        closePinModal();
        const cb = onSuccessCallback;
        onSuccessCallback = null;
        if (typeof cb === 'function') cb();
    } else {
        const pinBox = document.querySelector('#pin-modal-overlay .pin-modal');
        if (pinBox) {
            pinBox.classList.remove('shake-animation');
            void pinBox.offsetWidth;
            pinBox.classList.add('shake-animation');
        }
        failedAttempts++;
        if (failedAttempts >= MAX_ATTEMPTS) {
            startLockoutCountdown();
        } else {
            const left = MAX_ATTEMPTS - failedAttempts;
            setModalLabels('Enter PIN', 'Unlock to continue', `Wrong PIN (${left} attempt${left === 1 ? '' : 's'} left)`);
        }
    }
}

function appendDigit(digit) {
    if (lockoutUntil > Date.now()) return;
    if (enteredDigits.length >= 4) return;
    enteredDigits.push(String(digit));
    updateDots();
    if (enteredDigits.length === 4) {
        handleFourDigitsCompleted();
    }
}

function removeLastDigit() {
    if (lockoutUntil > Date.now()) return;
    enteredDigits.pop();
    updateDots();
}

function closePinModal() {
    const { overlay } = getElements();
    overlay?.classList.add('hidden');
    enteredDigits = [];
    updateDots();
}

/** Prompt the user to enter (or initially create) the 4-digit security PIN. */
export async function promptSecurityPinGatekeeper(onSuccess, required = false) {
    await migrateLegacyPinIfNeeded();
    const { overlay, cancelBtn } = getElements();
    if (!overlay) return;

    onSuccessCallback = onSuccess;
    isRequiredGate = required;
    enteredDigits = [];
    updateDots();

    if (cancelBtn) {
        cancelBtn.style.visibility = required ? 'hidden' : 'visible';
    }

    const hasPin = Boolean(localStorage.getItem(PIN_HASH_KEY));
    if (!hasPin) {
        currentMode = 'setup-first';
        pendingSetupPin = '';
        setModalLabels('Create PIN', 'Set a 4-digit security PIN for your notes');
    } else {
        currentMode = 'verify';
        setModalLabels('Enter PIN', required ? 'Enter your PIN to unlock My Brain' : 'Enter PIN to continue');
    }

    overlay.classList.remove('hidden');
}

/** Allow user to change their existing PIN after verifying the current one. */
export function promptChangePin() {
    promptSecurityPinGatekeeper(() => {
        const { overlay, cancelBtn } = getElements();
        currentMode = 'setup-first';
        pendingSetupPin = '';
        onSuccessCallback = null;
        isRequiredGate = false;
        enteredDigits = [];
        updateDots();
        if (cancelBtn) cancelBtn.style.visibility = 'visible';
        setModalLabels('New PIN', 'Enter a new 4-digit security PIN');
        overlay?.classList.remove('hidden');
    }, false);
}

/** Initialize PIN keypad clicks, keyboard support, and startup lock gate. */
export function initPinSecurity() {
    const { overlay, cancelBtn, backspaceBtn } = getElements();

    document.querySelectorAll('.pin-key[data-key]').forEach(keyEl => {
        keyEl.addEventListener('click', () => {
            appendDigit(keyEl.getAttribute('data-key'));
        });
    });

    backspaceBtn?.addEventListener('click', removeLastDigit);

    cancelBtn?.addEventListener('click', () => {
        if (isRequiredGate) {
            enteredDigits = [];
            updateDots();
            return;
        }
        onSuccessCallback = null;
        closePinModal();
    });

    document.addEventListener('keydown', (e) => {
        if (!overlay || overlay.classList.contains('hidden')) return;
        if (/^[0-9]$/.test(e.key)) {
            e.preventDefault();
            appendDigit(e.key);
        } else if (e.key === 'Backspace') {
            e.preventDefault();
            removeLastDigit();
        } else if (e.key === 'Escape' && !isRequiredGate) {
            e.preventDefault();
            onSuccessCallback = null;
            closePinModal();
        }
    });

    promptSecurityPinGatekeeper(() => {}, true);
}
