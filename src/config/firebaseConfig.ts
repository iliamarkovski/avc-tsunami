import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { environment } from './environment';

export const firebaseConfig = environment.firebase;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore();
auth.languageCode = 'bg';

export { auth, db };
