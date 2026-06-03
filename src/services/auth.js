import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

// ─── Inscription ──────────────────────────────────────────────────────────────
export const register = async (name, email, password, role = 'user', phone = '') => {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);

  // Profil utilisateur
  await setDoc(doc(db, 'users', user.uid), {
    name,
    email,
    role,
    phone,
    createdAt: new Date(),
  });

  // Si chauffeur → créer son profil chauffeur
  if (role === 'driver') {
    await setDoc(doc(db, 'drivers', user.uid), {
      userId: user.uid,
      name,
      vehicleInfo: '',
      vehiclePlate: '',
      isAvailable: false,
      currentLat: null,
      currentLng: null,
      averageRating: 0,
      totalRatings: 0,
      updatedAt: new Date(),
    });
  }

  return user;
};

// ─── Connexion ────────────────────────────────────────────────────────────────
export const login = async (email, password) => {
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  const userDoc = await getDoc(doc(db, 'users', user.uid));
  if (!userDoc.exists()) throw new Error('Profil introuvable');
  return { uid: user.uid, ...userDoc.data() };
};

// ─── Déconnexion ──────────────────────────────────────────────────────────────
export const logout = () => signOut(auth);

// ─── Récupérer le profil ──────────────────────────────────────────────────────
export const getUserProfile = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { uid, ...snap.data() } : null;
};
