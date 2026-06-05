import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db } from './firebase';

const CACHE_KEY = (uid) => `profile_${uid}`;

const saveCache = async (profile) => {
  try {
    await AsyncStorage.setItem(CACHE_KEY(profile.uid), JSON.stringify(profile));
  } catch {}
};

const loadCache = async (uid) => {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY(uid));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const isOfflineError = (e) =>
  (e.code || '').includes('unavailable') ||
  (e.message || '').toLowerCase().includes('offline');

// ─── Inscription ──────────────────────────────────────────────────────────────
export const register = async (name, email, password, role = 'user', phone = '') => {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);

  const profile = { uid: user.uid, name, email, role, phone };

  await setDoc(doc(db, 'users', user.uid), {
    name, email, role, phone, createdAt: new Date(),
  });

  if (role === 'driver') {
    await setDoc(doc(db, 'drivers', user.uid), {
      userId: user.uid, name, vehicleInfo: '', vehiclePlate: '',
      isAvailable: false, currentLat: null, currentLng: null,
      averageRating: 0, totalRatings: 0, updatedAt: new Date(),
    });
  }

  await saveCache(profile);
  return user;
};

// ─── Connexion ────────────────────────────────────────────────────────────────
export const login = async (email, password) => {
  const { user } = await signInWithEmailAndPassword(auth, email, password);

  try {
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (userDoc.exists()) {
      const profile = { uid: user.uid, ...userDoc.data() };
      await saveCache(profile);
      return profile;
    }
  } catch (e) {
    if (isOfflineError(e)) {
      const cached = await loadCache(user.uid);
      if (cached) return cached;
    }
    throw e;
  }

  // Firestore a répondu mais le document n'existe pas → essayer le cache
  const cached = await loadCache(user.uid);
  if (cached) return cached;
  throw new Error('Profil introuvable');
};

// ─── Déconnexion ──────────────────────────────────────────────────────────────
export const logout = () => signOut(auth);

// ─── Récupérer le profil ──────────────────────────────────────────────────────
export const getUserProfile = async (uid) => {
  const cached = await loadCache(uid);

  try {
    // Timeout de 6s : Firestore peut rester bloqué indéfiniment sur réseau instable
    const snap = await Promise.race([
      getDoc(doc(db, 'users', uid)),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 6000)),
    ]);
    if (snap.exists()) {
      const profile = { uid, ...snap.data() };
      await saveCache(profile);
      return profile;
    }
    return cached;
  } catch (e) {
    // Réseau indisponible ou timeout : utiliser le cache si possible
    if (cached) return cached;
    throw e;
  }
};
