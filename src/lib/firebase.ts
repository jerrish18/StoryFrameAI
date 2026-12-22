import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
const local = import.meta.env.VITE_USE_EMULATORS === 'true';
const firebaseConfig = local ? {
  projectId: 'demo-storyframe', apiKey: 'demo-key', authDomain: 'localhost',
  firestoreDatabaseId: '(default)',
} : JSON.parse(import.meta.env.VITE_FIREBASE_CONFIG || '{}');
if (!firebaseConfig.projectId) throw new Error('Configure Firebase or enable the local emulators.');

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
if (local) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings:true});
  connectFirestoreEmulator(db, '127.0.0.1', 18083);
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
