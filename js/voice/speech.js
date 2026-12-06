/**
 * Web Speech API dictation with persisted AR/EN language toggle.
 */
import { showToast } from '../core/toast.js';

const VOICE_LANG_KEY = 'my_brain_voice_lang';

/** Initialize voice input buttons and the AR/EN language toggle. */
export function initSpeechRecognition() {
    const langToggleBtn = document.getElementById('voice-lang-btn');
    let currentLang = localStorage.getItem(VOICE_LANG_KEY) || 'ar-EG';

    const updateLangLabel = () => {
        if (!langToggleBtn) return;
        langToggleBtn.textContent = currentLang.startsWith('ar') ? 'AR' : 'EN';
        langToggleBtn.title = currentLang.startsWith('ar') ? 'Voice input: Arabic (click for English)' : 'Voice input: English (click for Arabic)';
    };

    updateLangLabel();

    langToggleBtn?.addEventListener('click', () => {
        currentLang = currentLang.startsWith('ar') ? 'en-US' : 'ar-EG';
        localStorage.setItem(VOICE_LANG_KEY, currentLang);
        updateLangLabel();
        showToast(`Voice language: ${currentLang.startsWith('ar') ? 'Arabic (EG)' : 'English (US)'}`, 'info', 2000);
    });

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
        document.querySelectorAll('.audio-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                showToast('Voice dictation is not supported in this browser.', 'warning');
            });
        });
        return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    let activeBtn = null;
    let activeInput = null;

    recognition.onresult = (evt) => {
        if (!activeInput) return;
        const transcript = evt.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
            activeInput.value += (activeInput.value ? ' ' : '') + transcript;
            activeInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };

    recognition.onerror = (evt) => {
        activeBtn?.classList.remove('recording');
        activeBtn = null;
        if (evt?.error && evt.error !== 'aborted' && evt.error !== 'no-speech') {
            showToast(`Microphone error: ${evt.error}`, 'error');
        }
    };

    recognition.onend = () => {
        activeBtn?.classList.remove('recording');
        activeBtn = null;
        activeInput = null;
    };

    document.querySelectorAll('.audio-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const container = btn.closest('.input-glass, .note-modal');
            const targetInput = container?.querySelector('.note-input, #note-modal-textarea');
            if (!targetInput) return;

            if (btn.classList.contains('recording')) {
                recognition.stop();
                return;
            }

            if (activeBtn && activeBtn !== btn) {
                recognition.stop();
            }

            activeBtn = btn;
            activeInput = targetInput;
            recognition.lang = currentLang;
            btn.classList.add('recording');
            try {
                recognition.start();
            } catch {
                btn.classList.remove('recording');
                activeBtn = null;
            }
        });
    });
}
