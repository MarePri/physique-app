import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth'
import { auth } from '@/lib/firebase'

export async function signInWithEmail(email: string, password: string) {
  if (!auth) throw new Error('Firebase not configured — set VITE_FIREBASE_* env vars.')
  await signInWithEmailAndPassword(auth, email, password)
}

export async function signUpWithEmail(email: string, password: string) {
  if (!auth) throw new Error('Firebase not configured — set VITE_FIREBASE_* env vars.')
  await createUserWithEmailAndPassword(auth, email, password)
}

export async function signOutUser() {
  if (!auth) throw new Error('Firebase not configured — set VITE_FIREBASE_* env vars.')
  await firebaseSignOut(auth)
}
