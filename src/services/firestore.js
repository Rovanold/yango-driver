import firestore from '@react-native-firebase/firestore';

// ─── Constantes tarifaires ────────────────────────────────────────────────────
const BASE_FARE     = 500;
const PER_KM_RATE   = 300;
const PER_MIN_RATE  = 20;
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
  const ref = await firestore().collection('rides').add({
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
    requestedAt: firestore.FieldValue.serverTimestamp(),
    acceptedAt: null,
    completedAt: null,
  });
  return ref.id;
};

// ─── Trouver les 3 chauffeurs les plus proches ────────────────────────────────
export const findNearbyDrivers = async (originLat, originLng) => {
  const snap = await firestore().collection('drivers').where('isAvailable', '==', true).get();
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
  const rideRef = firestore().collection('rides').doc(rideId);
  const ride = await rideRef.get();
  if (!ride.exists) throw new Error('Course introuvable');
  const data = ride.data();
  if (data.status !== 'pending') throw new Error('Course non disponible');
  if (data.driverId) throw new Error('Course deja acceptee par un autre chauffeur');

  await rideRef.update({
    driverId,
    status: 'accepted',
    acceptedAt: firestore.FieldValue.serverTimestamp(),
  });
};

// ─── Mettre à jour le statut ──────────────────────────────────────────────────
export const updateRideStatus = async (rideId, status, actorId, actorRole) => {
  const rideRef = firestore().collection('rides').doc(rideId);
  const ride = await rideRef.get();
  if (!ride.exists) throw new Error('Course introuvable');
  const data = ride.data();

  if (actorRole === 'driver' && data.driverId !== actorId)
    throw new Error('Non autorise : cette course ne vous appartient pas');
  if (actorRole === 'user' && data.userId !== actorId)
    throw new Error('Non autorise');
  if (actorRole === 'user' && !['pending', 'accepted'].includes(data.status))
    throw new Error('Annulation impossible a ce stade');

  const update = { status };
  if (status === 'completed') update.completedAt = firestore.FieldValue.serverTimestamp();
  await rideRef.update(update);
};

// ─── Position du chauffeur ────────────────────────────────────────────────────
export const updateDriverLocation = async (driverId, lat, lng) => {
  await firestore().collection('drivers').doc(driverId).update({
    currentLat: lat,
    currentLng: lng,
    updatedAt: firestore.FieldValue.serverTimestamp(),
  });
};

// ─── Disponibilite du chauffeur ───────────────────────────────────────────────
export const setDriverAvailability = async (driverId, isAvailable) => {
  await firestore().collection('drivers').doc(driverId).set({ isAvailable }, { merge: true });
};

// ─── Evaluer une course ───────────────────────────────────────────────────────
export const rateRide = async (rideId, ratedByUserId, driverId, score, comment = '') => {
  const ride = await firestore().collection('rides').doc(rideId).get();
  if (!ride.exists || ride.data().status !== 'completed')
    throw new Error('La course doit etre terminee pour etre evaluee');

  await firestore().collection('ratings').add({
    rideId, ratedByUserId, driverId, score, comment,
    createdAt: firestore.FieldValue.serverTimestamp(),
  });

  const ratingsSnap = await firestore().collection('ratings').where('driverId', '==', driverId).get();
  const scores = ratingsSnap.docs.map(d => d.data().score);
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  await firestore().collection('drivers').doc(driverId).update({
    averageRating: Math.round(avg * 10) / 10,
    totalRatings: scores.length,
  });
};

// ─── Listeners temps reel ─────────────────────────────────────────────────────

export const listenToUserActiveRide = (userId, callback) =>
  firestore().collection('rides').where('userId', '==', userId).onSnapshot(snap => {
    const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const active = rides.find(r => ['pending', 'accepted', 'in_progress'].includes(r.status));
    callback(active || null);
  });

export const listenToDriverActiveRide = (driverId, callback) =>
  firestore().collection('rides').where('driverId', '==', driverId).onSnapshot(snap => {
    const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const active = rides.find(r => ['accepted', 'in_progress'].includes(r.status));
    callback(active || null);
  });

export const listenToPendingRides = (callback) =>
  firestore().collection('rides').where('status', '==', 'pending').onSnapshot(snap => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });

export const listenToDriver = (driverId, callback) =>
  firestore().collection('drivers').doc(driverId).onSnapshot(snap => {
    if (snap.exists) callback({ id: snap.id, ...snap.data() });
  });

// ─── Requetes ponctuelles ─────────────────────────────────────────────────────

export const getUserRides = async (userId) => {
  const snap = await firestore().collection('rides').where('userId', '==', userId).get();
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      const tA = a.requestedAt?.seconds || 0;
      const tB = b.requestedAt?.seconds || 0;
      return tB - tA;
    });
};

export const getDriverRides = async (driverId) => {
  const snap = await firestore().collection('rides').where('driverId', '==', driverId).get();
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
};

export const getAllDrivers = async () => {
  const snap = await firestore().collection('drivers').get();
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const getAllRides = async () => {
  const snap = await firestore().collection('rides').get();
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.requestedAt?.seconds || 0) - (a.requestedAt?.seconds || 0));
};
