import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { environment } from './environment';

const app = initializeApp(environment.firebase);
const auth = getAuth(app);
const db = getFirestore();
auth.languageCode = 'bg';

export { auth, db };
