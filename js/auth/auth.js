/**
 * Firebase Google Authentication wiring and user profile header updates.
 */
import { signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { auth, googleAuthProvider } from '../config/firebase-config.js';
import { setCurrentUser } from '../core/state.js';
import { synchronizeNotes } from '../data/notes-repository.js';
import { showToast } from '../core/toast.js';

/** Initialize auth listeners and bind Sign In / Sign Out buttons. */
export function initAuth() {
    const loginBtn = document.getElementById('login-btn');
    const logoutBtn = document.getElementById('logout-btn');
    const userProfile = document.getElementById('user-profile');
    const userNameSpan = document.getElementById('user-name');
    const userAvatar = document.getElementById('user-avatar');

    onAuthStateChanged(auth, async (user) => {
        setCurrentUser(user);
        if (user) {
            if (userNameSpan) userNameSpan.textContent = user.displayName || user.email || 'User';
            if (userAvatar) {
                userAvatar.src = user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=2e3a34&color=fff`;
            }
            loginBtn?.classList.add('hidden');
            userProfile?.classList.remove('hidden');
        } else {
            loginBtn?.classList.remove('hidden');
            userProfile?.classList.add('hidden');
        }
        await synchronizeNotes();
    });

    loginBtn?.addEventListener('click', async () => {
        try {
            await signInWithPopup(auth, googleAuthProvider);
            showToast('Signed in successfully', 'info');
        } catch (err) {
            console.error('Sign-in error:', err);
            if (err?.code !== 'auth/popup-closed-by-user') {
                showToast('Sign-in failed. Check popup permissions or network.', 'error');
            }
        }
    });

    logoutBtn?.addEventListener('click', async () => {
        try {
            await signOut(auth);
            showToast('Signed out (Guest mode)', 'info');
        } catch (err) {
            console.error('Sign-out error:', err);
            showToast('Could not sign out.', 'error');
        }
    });
}
