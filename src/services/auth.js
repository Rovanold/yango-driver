import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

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

// Réessaie .get() jusqu'à 3 fois dans ~6s — utile sur réseau instable
const retryGet = async (docRef, { attempts = 3, perAttemptMs = 1800, delayMs = 300 } = {}) => {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise(r => setTimeout(r, delayMs));
    try {
      return await Promise.race([
        docRef.get(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('network_slow')), perAttemptMs)),
      ]);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
};

// ─── Inscription ──────────────────────────────────────────────────────────────
export const register = async (name, email, password, role = 'user', phone = '', vehicleInfo = '', vehiclePlate = '') => {
  const { user } = await auth().createUserWithEmailAndPassword(email, password);
  const profile = { uid: user.uid, name, email, role, phone };

  await firestore().collection('users').doc(user.uid).set({
    name, email, role, phone,
    createdAt: firestore.FieldValue.serverTimestamp(),
  });

  if (role === 'driver') {
    await firestore().collection('drivers').doc(user.uid).set({
      userId: user.uid, name, vehicleInfo, vehiclePlate,
      isAvailable: false, currentLat: null, currentLng: null,
      averageRating: 0, totalRatings: 0,
      updatedAt: firestore.FieldValue.serverTimestamp(),
    });
  }

  await saveCache(profile);
  return user;
};

// ─── Connexion ────────────────────────────────────────────────────────────────
export const login = async (email, password) => {
  const { user } = await auth().signInWithEmailAndPassword(email, password);
  const cached = await loadCache(user.uid);

  try {
    const snap = await retryGet(firestore().collection('users').doc(user.uid));
    if (snap.exists) {
      const profile = { uid: user.uid, ...snap.data() };
      await saveCache(profile);
      return profile;
    }
    if (cached) return cached;
    throw new Error('Profil introuvable. Recréez votre compte.');
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
};

// ─── Déconnexion ──────────────────────────────────────────────────────────────
export const logout = () => auth().signOut();

// ─── Récupérer le profil ──────────────────────────────────────────────────────
export const getUserProfile = async (uid) => {
  const cached = await loadCache(uid);
  try {
    const snap = await retryGet(firestore().collection('users').doc(uid));
    if (snap.exists) {
      const profile = { uid, ...snap.data() };
      await saveCache(profile);
      return profile;
    }
    return cached;
  } catch (e) {
    if (cached) return cached;
    throw e;
  }
};
