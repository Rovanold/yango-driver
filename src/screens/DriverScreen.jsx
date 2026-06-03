import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ScrollView, FlatList, SafeAreaView, ActivityIndicator,
} from 'react-native';
import { requestLocationPermission, watchPosition, clearWatch } from '../services/location';
import { useAuth } from '../context/AuthContext';
import {
  acceptRide, listenToDriverActiveRide, listenToPendingRides,
  updateRideStatus, updateDriverLocation, setDriverAvailability,
  haversine,
} from '../services/firestore';

export default function DriverScreen() {
  const { user, signOut } = useAuth();
  const driverId = user?.uid;

  const [isAvailable, setIsAvailable]   = useState(false);
  const [driverCoord, setDriverCoord]   = useState(null);
  const [activeRide, setActiveRide]     = useState(null);
  const [pendingRides, setPendingRides] = useState([]);
  const [loading, setLoading]           = useState(false);

  const locationSubRef     = useRef(null);
  const pendingUnsubRef    = useRef(null);
  const activeRideUnsubRef = useRef(null);

  // ─── Géolocalisation continue ─────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      const granted = await requestLocationPermission();
      if (!granted) return;

      locationSubRef.current = watchPosition(
        ({ latitude, longitude }) => {
          setDriverCoord({ latitude, longitude });
          if (isAvailable) {
            updateDriverLocation(driverId, latitude, longitude).catch(() => {});
          }
        },
        (err) => console.warn('Location error:', err)
      );
    })();
    return () => { if (locationSubRef.current != null) clearWatch(locationSubRef.current); };
  }, [isAvailable]);

  // ─── Écouter la course active ─────────────────────────────────────────────
  useEffect(() => {
    if (!driverId) return;
    const unsub = listenToDriverActiveRide(driverId, (ride) => {
      setActiveRide(ride);
      if (ride) {
        pendingUnsubRef.current?.();
        pendingUnsubRef.current = null;
        setPendingRides([]);
      }
    });
    activeRideUnsubRef.current = unsub;
    return () => unsub();
  }, [driverId]);

  // ─── Écouter les courses en attente ───────────────────────────────────────
  useEffect(() => {
    if (isAvailable && !activeRide) {
      pendingUnsubRef.current = listenToPendingRides((rides) => {
        const nearby = rides
          .filter(r => !driverCoord || haversine(
            driverCoord.latitude, driverCoord.longitude, r.originLat, r.originLng
          ) <= 10)
          .map(r => ({
            ...r,
            distanceToPickup: driverCoord
              ? haversine(driverCoord.latitude, driverCoord.longitude, r.originLat, r.originLng)
              : null,
          }))
          .sort((a, b) => (a.distanceToPickup || 99) - (b.distanceToPickup || 99));
        setPendingRides(nearby);
      });
    } else {
      pendingUnsubRef.current?.();
      pendingUnsubRef.current = null;
      setPendingRides([]);
    }
    return () => pendingUnsubRef.current?.();
  }, [isAvailable, activeRide]);

  // ─── Basculer disponibilité ───────────────────────────────────────────────
  const toggleAvailability = async () => {
    const next = !isAvailable;
    try {
      await setDriverAvailability(driverId, next);
      setIsAvailable(next);
      if (driverCoord && next) {
        await updateDriverLocation(driverId, driverCoord.latitude, driverCoord.longitude);
      }
    } catch (e) { Alert.alert('Erreur', e.message); }
  };

  // ─── Accepter une course ──────────────────────────────────────────────────
  const handleAccept = async (rideId) => {
    setLoading(true);
    try { await acceptRide(rideId, driverId); }
    catch (e) { Alert.alert('Erreur', e.message); }
    finally { setLoading(false); }
  };

  // ─── Changer le statut ────────────────────────────────────────────────────
  const handleStatus = (newStatus) => {
    const labels = { in_progress: 'démarrer la course', completed: 'terminer la course' };
    Alert.alert('Confirmation', `Voulez-vous ${labels[newStatus]} ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Confirmer', onPress: async () => {
        try { await updateRideStatus(activeRide.id, newStatus, driverId, 'driver'); }
        catch (e) { Alert.alert('Erreur', e.message); }
      }},
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>🚗 Yango Driver</Text>
          <Text style={styles.headerSub}>Bonjour, {user?.name?.split(' ')[0]}</Text>
        </View>
        <TouchableOpacity onPress={signOut}><Text style={styles.logoutBtn}>Déco</Text></TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>

        {/* Carte disponibilité */}
        <View style={styles.availCard}>
          <View>
            <Text style={styles.availStatus}>
              {isAvailable ? '🟢 Disponible' : '🔴 Indisponible'}
            </Text>
            <Text style={styles.availSub}>
              {driverCoord
                ? `Position: ${driverCoord.latitude.toFixed(4)}, ${driverCoord.longitude.toFixed(4)}`
                : 'Localisation en cours...'}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.toggleBtn, isAvailable && styles.toggleBtnActive]}
            onPress={toggleAvailability}
          >
            <Text style={styles.toggleBtnText}>{isAvailable ? 'Pause' : 'Démarrer'}</Text>
          </TouchableOpacity>
        </View>

        {/* Course active */}
        {activeRide && (
          <View style={styles.activeCard}>
            <Text style={styles.activeTitle}>
              {activeRide.status === 'accepted'    ? '🚗 En route vers le client'
              : activeRide.status === 'in_progress' ? '🏁 Course en cours'
              : '✅ Course terminée'}
            </Text>

            <View style={styles.rideRow}>
              <Text style={styles.rideIcon}>📍</Text>
              <Text style={styles.rideAddr} numberOfLines={2}>{activeRide.originAddress || 'Prise en charge'}</Text>
            </View>
            <View style={styles.rideLine} />
            <View style={styles.rideRow}>
              <Text style={styles.rideIcon}>🏁</Text>
              <Text style={styles.rideAddr} numberOfLines={2}>{activeRide.destAddress || 'Destination'}</Text>
            </View>

            {activeRide.estimatedPrice && (
              <Text style={styles.ridePrice}>
                💰 {activeRide.estimatedPrice.toLocaleString()} FCFA
                {activeRide.estimatedDistance ? ` · ${activeRide.estimatedDistance.toFixed(1)} km` : ''}
              </Text>
            )}

            <View style={styles.actionBtns}>
              {activeRide.status === 'accepted' && (
                <TouchableOpacity style={styles.startBtn} onPress={() => handleStatus('in_progress')}>
                  <Text style={styles.startBtnText}>▶ Démarrer la course</Text>
                </TouchableOpacity>
              )}
              {activeRide.status === 'in_progress' && (
                <TouchableOpacity style={styles.finishBtn} onPress={() => handleStatus('completed')}>
                  <Text style={styles.finishBtnText}>✓ Terminer la course</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Courses en attente */}
        {!activeRide && isAvailable && (
          <>
            <Text style={styles.sectionTitle}>
              Courses disponibles {pendingRides.length > 0 ? `(${pendingRides.length})` : ''}
            </Text>

            {pendingRides.length === 0 ? (
              <View style={styles.waitingBox}>
                <ActivityIndicator color="#FF6B00" />
                <Text style={styles.waitingText}>En attente de courses à proximité...</Text>
              </View>
            ) : (
              pendingRides.map(item => (
                <View key={item.id} style={styles.rideCard}>
                  <View style={styles.rideCardHeader}>
                    <Text style={styles.rideCardDist}>
                      🚗 {item.distanceToPickup ? `${item.distanceToPickup.toFixed(1)} km` : '?'} de vous
                    </Text>
                    <Text style={styles.rideCardPrice}>
                      {item.estimatedPrice ? `${item.estimatedPrice.toLocaleString()} FCFA` : '—'}
                    </Text>
                  </View>
                  <View style={styles.rideRow}>
                    <Text style={styles.rideIcon}>📍</Text>
                    <Text style={styles.rideAddr} numberOfLines={1}>{item.originAddress || 'Départ'}</Text>
                  </View>
                  <View style={styles.rideRow}>
                    <Text style={styles.rideIcon}>🏁</Text>
                    <Text style={styles.rideAddr} numberOfLines={1}>{item.destAddress || 'Destination'}</Text>
                  </View>
                  {item.estimatedDistance && (
                    <Text style={styles.rideMeta}>
                      {item.estimatedDistance.toFixed(1)} km · {item.estimatedDuration} min
                    </Text>
                  )}
                  <TouchableOpacity
                    style={[styles.acceptBtn, loading && styles.btnDisabled]}
                    onPress={() => handleAccept(item.id)}
                    disabled={loading}
                  >
                    <Text style={styles.acceptBtnText}>
                      {loading ? 'Acceptation...' : '✓ Accepter cette course'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </>
        )}

        {/* Message si indisponible */}
        {!activeRide && !isAvailable && (
          <View style={styles.offlineBox}>
            <Text style={styles.offlineIcon}>😴</Text>
            <Text style={styles.offlineText}>Vous êtes hors ligne.</Text>
            <Text style={styles.offlineSub}>Appuyez sur "Démarrer" pour recevoir des courses.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F8F8' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FF6B00',
  },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  headerSub:   { color: 'rgba(255,255,255,0.8)', fontSize: 12 },
  logoutBtn:   { color: 'rgba(255,255,255,0.85)', fontSize: 13 },

  content:      { padding: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 15, fontWeight: 'bold', color: '#333', marginBottom: 10, marginTop: 4 },

  // Disponibilité
  availCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  availStatus: { fontSize: 15, fontWeight: 'bold', color: '#333' },
  availSub:    { fontSize: 11, color: '#aaa', marginTop: 3 },
  toggleBtn:   { backgroundColor: '#E0E0E0', paddingHorizontal: 18, paddingVertical: 9, borderRadius: 20 },
  toggleBtnActive: { backgroundColor: '#FF6B00' },
  toggleBtnText:   { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  // Course active
  activeCard: {
    backgroundColor: '#FFF3E0', borderRadius: 16, padding: 16, marginBottom: 16,
    borderLeftWidth: 4, borderLeftColor: '#FF6B00',
  },
  activeTitle: { fontSize: 15, fontWeight: 'bold', color: '#E65100', marginBottom: 12 },
  ridePrice:   { fontSize: 15, fontWeight: 'bold', color: '#FF6B00', marginTop: 10, marginBottom: 12 },
  actionBtns:  { gap: 8 },
  startBtn:    { backgroundColor: '#2196F3', padding: 13, borderRadius: 12, alignItems: 'center' },
  startBtnText:{ color: '#fff', fontWeight: 'bold' },
  finishBtn:   { backgroundColor: '#4CAF50', padding: 13, borderRadius: 12, alignItems: 'center' },
  finishBtnText: { color: '#fff', fontWeight: 'bold' },

  // Carte course en attente
  rideCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  rideCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  rideCardDist:   { fontSize: 13, fontWeight: '600', color: '#555' },
  rideCardPrice:  { fontSize: 14, fontWeight: 'bold', color: '#FF6B00' },
  rideRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 4 },
  rideIcon:  { fontSize: 16, marginTop: 2 },
  rideAddr:  { flex: 1, fontSize: 13, color: '#555' },
  rideLine:  { height: 1, backgroundColor: '#F0F0F0', marginVertical: 6, marginLeft: 24 },
  rideMeta:  { fontSize: 12, color: '#aaa', marginTop: 4, marginBottom: 10 },
  acceptBtn: { backgroundColor: '#FF6B00', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  acceptBtnText: { color: '#fff', fontWeight: 'bold' },
  btnDisabled: { opacity: 0.6 },

  // États vides
  waitingBox:  { alignItems: 'center', padding: 30, gap: 12 },
  waitingText: { color: '#888', fontSize: 14 },
  offlineBox:  { alignItems: 'center', padding: 40, gap: 8 },
  offlineIcon: { fontSize: 48 },
  offlineText: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  offlineSub:  { fontSize: 13, color: '#888', textAlign: 'center' },
});
