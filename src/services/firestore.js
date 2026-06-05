import {
  collection, doc, addDoc, getDoc, getDocs, setDoc, updateDoc,
  query, where, orderBy, onSnapshot, serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';

// ─── Constantes tarifaires ────────────────────────────────────────────────────
const BASE_FARE     = 500;   // FCFA
const PER_KM_RATE   = 300;   // FCFA/km
const PER_MIN_RATE  = 20;    // FCFA/min
const MAX_RADIUS_KM = 10;
const MAX_DRIVERS   = 3;

// ─── Haversine ────────────────────────────────────────────────────────────────
export const haversine = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// ─── Calcul du prix ───────────────────────────────────────────────────────────
export const calculatePrice = (distKm, durationMin) =>
  Math.round(BASE_FARE + distKm * PER_KM_RATE + durationMin * PER_MIN_RATE);

// ─── Créer une course ─────────────────────────────────────────────────────────
export const createRide = async (userId, origin, dest, estimatedDistance, estimatedDuration, estimatedPrice) => {
  const ref = await addDoc(collection(db, 'rides'), {
    userId,
    driverId: null,
    originLat: origin.lat,
    originLng: origin.lng,
    originAddress: origin.address || '',
    destLat: dest.lat,
    destLng: dest.lng,
    destAddress: dest.address || '',
    status: 'pending',
    estimatedDistance,
    estimatedDuration,
    estimatedPrice,
    requestedAt: serverTimestamp(),
    acceptedAt: null,
    completedAt: null,
  });
  return ref.id;
};

// ─── Trouver les 3 chauffeurs les plus proches ────────────────────────────────
export const findNearbyDrivers = async (originLat, originLng) => {
  const q = query(collection(db, 'drivers'), where('isAvailable', '==', true));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(d => d.currentLat && d.currentLng)
    .map(d => ({
      ...d,
      distance: haversine(originLat, originLng, d.currentLat, d.currentLng),
    }))
    .filter(d => d.distance <= MAX_RADIUS_KM)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_DRIVERS);
};

// ─── Accepter une course ──────────────────────────────────────────────────────
export const acceptRide = async (rideId, driverId) => {
  const rideRef = doc(db, 'rides', rideId);
  const ride = await getDoc(rideRef);
  if (!ride.exists()) throw new Error('Course introuvable');
  const data = ride.data();
  if (data.status !== 'pending') throw new Error('Course non disponible');
  if (data.driverId) throw new Error('Course déjà acceptée par un autre chauffeur');

  await updateDoc(rideRef, {
    driverId,
    status: 'accepted',
    acceptedAt: serverTimestamp(),
  });
};

// ─── Mettre à jour le statut ──────────────────────────────────────────────────
export const updateRideStatus = async (rideId, status, actorId, actorRole) => {
  const rideRef = doc(db, 'rides', rideId);
  const ride = await getDoc(rideRef);
  if (!ride.exists()) throw new Error('Course introuvable');
  const data = ride.data();

  if (actorRole === 'driver' && data.driverId !== actorId)
    throw new Error('Non autorisé : cette course ne vous appartient pas');
  if (actorRole === 'user' && data.userId !== actorId)
    throw new Error('Non autorisé');
  if (actorRole === 'user' && !['pending', 'accepted'].includes(data.status))
    throw new Error('Annulation impossible à ce stade');

  const update = { status };
  if (status === 'completed') update.completedAt = serverTimestamp();
  await updateDoc(rideRef, update);
};

// ─── Position du chauffeur ────────────────────────────────────────────────────
export const updateDriverLocation = async (driverId, lat, lng) => {
  await updateDoc(doc(db, 'drivers', driverId), {
    currentLat: lat,
    currentLng: lng,
    updatedAt: serverTimestamp(),
  });
};

// ─── Disponibilité du chauffeur ───────────────────────────────────────────────
export const setDriverAvailability = async (driverId, isAvailable) => {
  // setDoc+merge crée le doc s'il n'existe pas (ex: inscription incomplète)
  await setDoc(doc(db, 'drivers', driverId), { isAvailable }, { merge: true });
};

// ─── Évaluer une course ───────────────────────────────────────────────────────
export const rateRide = async (rideId, ratedByUserId, driverId, score, comment = '') => {
  const ride = await getDoc(doc(db, 'rides', rideId));
  if (!ride.exists() || ride.data().status !== 'completed')
    throw new Error('La course doit être terminée pour être évaluée');

  await addDoc(collection(db, 'ratings'), {
    rideId,
    ratedByUserId,
    driverId,
    score,
    comment,
    createdAt: serverTimestamp(),
  });

  // Recalculer la note moyenne du chauffeur
  const ratingsSnap = await getDocs(
    query(collection(db, 'ratings'), where('driverId', '==', driverId))
  );
  const scores = ratingsSnap.docs.map(d => d.data().score);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  await updateDoc(doc(db, 'drivers', driverId), {
    averageRating: Math.round(avg * 10) / 10,
    totalRatings: scores.length,
  });
};

// ─── Listeners temps réel ─────────────────────────────────────────────────────

/** Écoute la course active d'un utilisateur (pending | accepted | in_progress) */
export const listenToUserActiveRide = (userId, callback) => {
  const q = query(collection(db, 'rides'), where('userId', '==', userId));
  return onSnapshot(q, snap => {
    const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const active = rides.find(r => ['pending', 'accepted', 'in_progress'].includes(r.status));
    callback(active || null);
  });
};

/** Écoute la course active d'un chauffeur (accepted | in_progress) */
export const listenToDriverActiveRide = (driverId, callback) => {
  const q = query(collection(db, 'rides'), where('driverId', '==', driverId));
  return onSnapshot(q, snap => {
    const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const active = rides.find(r => ['accepted', 'in_progress'].includes(r.status));
    callback(active || null);
  });
};

/** Écoute toutes les courses en attente (pour le chauffeur disponible) */
export const listenToPendingRides = (callback) => {
  const q = query(collection(db, 'rides'), where('status', '==', 'pending'));
  return onSnapshot(q, snap => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

/** Écoute les infos d'un chauffeur (pour afficher sa position au client) */
export const listenToDriver = (driverId, callback) => {
  return onSnapshot(doc(db, 'drivers', driverId), snap => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

// ─── Requêtes ponctuelles ─────────────────────────────────────────────────────

export const getUserRides = async (userId) => {
  const q = query(collection(db, 'rides'), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const tA = a.requestedAt?.seconds || 0;
      const tB = b.requestedAt?.seconds || 0;
      return tB - tA;
    });
};

export const getDriverRides = async (driverId) => {
  const q = query(collection(db, 'rides'), where('driverId', '==', driverId));
  const snap = await getDocs(q);
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
};

export const getAllDrivers = async () => {
  const snap = await getDocs(collection(db, 'drivers'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const getAllRides = async () => {
  const snap = await getDocs(collection(db, 'rides'));
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
};
