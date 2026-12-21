import { createContext, ReactNode, useContext, useState, useEffect } from 'react';
import {
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  UserCredential,
  User,
} from 'firebase/auth';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { doc, getDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db, auth } from '@/config';
import { QUERY_KEYS } from '@/constants';
import { Roles } from '@/types';
import { setDocument } from '@/api';
import { toast } from 'sonner';

const AUTH_REQUEST_TIMEOUT_MS = 30_000;

export class AuthRequestTimeoutError extends Error {
  constructor() {
    super('Заявката за вход отнема твърде дълго. Проверете интернет връзката си и опитайте отново.');
    this.name = 'AuthRequestTimeoutError';
  }
}

export type UserInfo = {
  id?: string;
  email: string;
  role: Roles | null;
  customName: string | null;
  memberId: string;
  isPlayingCoach?: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  modifiedAt: Timestamp | null;
};

type AuthContextType = {
  login: (email: string, password: string) => Promise<UserCredential>;
  checkEmailExists: (email: string) => Promise<boolean>;
  createUser: (
    email: string,
    password: string,
    memberId: string,
    role?: Roles,
    customName?: string,
    isPlayingCoach?: boolean
  ) => Promise<User>;
  logout: () => Promise<void>;
  user: UserInfo | null;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const functions = getFunctions(auth.app, 'us-central1');
const checkEmailRegistered = httpsCallable<{ email: string }, { exists: boolean }>(
  functions,
  'checkEmailRegistered'
);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<AuthContextType['user']>(null);

  const login = async (email: string, password: string) => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      return await Promise.race([
        signInWithEmailAndPassword(auth, email, password),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new AuthRequestTimeoutError()), AUTH_REQUEST_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  };

  const checkEmailExists = async (email: string) => {
    const response = await checkEmailRegistered({ email });
    return response.data.exists;
  };

  const createUser = async (
    email: string,
    password: string,
    memberId: string,
    role?: Roles,
    customName?: string,
    isPlayingCoach = false
  ) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);

    await setDocument(QUERY_KEYS.USERS, userCredential.user.uid, {
      createdAt: serverTimestamp(),
      email,
      role: role || null,
      customName: customName || null,
      memberId,
      isPlayingCoach,
      isAdmin: false,
      isSuperAdmin: false,
      modifiedAt: null,
    } as UserInfo);

    return userCredential.user;
  };

  const getUser = async (currentUser: User): Promise<UserInfo | null> => {
    const userSnapshot = await getDoc(doc(db, QUERY_KEYS.USERS, currentUser.uid));
    return userSnapshot.exists() ? ({ ...userSnapshot.data(), id: currentUser.uid } as UserInfo) : null;
  };

  const logout = async () => {
    await signOut(auth);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setIsLoading(true);
      try {
        if (currentUser) {
          const userData = await getUser(currentUser);
          setUser(userData);
        } else {
          localStorage.clear();
          setUser(null);
        }
      } catch (error) {
        console.error('Failed to load authenticated user:', error);
        setUser(null);
        toast.error('Неуспешно зареждане на потребителския профил. Моля, опитайте отново.');
      } finally {
        setIsLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  return (
    <AuthContext.Provider value={{ login, checkEmailExists, createUser, logout, user, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within a AuthProvider');
  }
  return context;
};
