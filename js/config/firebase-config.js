/**
 * Firebase configuration and initialized SDK instances (App, Auth, Realtime DB).
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-database.js";

export const firebaseConfig = {
    apiKey: "AIzaSyBSjc2nSlXpJs3lQ6H2pG_RTtnW1FlVRUA",
    authDomain: "braindumpapp-e3777.firebaseapp.com",
    projectId: "braindumpapp-e3777",
    storageBucket: "braindumpapp-e3777.firebasestorage.app",
    messagingSenderId: "99304325929",
    appId: "1:99304325929:web:4f7893eeccb72ae628ad38",
    measurementId: "G-Z5SY33D9XK",
    databaseURL: "https://braindumpapp-e3777-default-rtdb.firebaseio.com"
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getDatabase(firebaseApp);
export const googleAuthProvider = new GoogleAuthProvider();
