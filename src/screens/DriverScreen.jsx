import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ScrollView, ActivityIndicator, Animated, Easing,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useAuth } from '../context/AuthContext';
import {
  acceptRide, listenToDriverActiveRide, listenToPendingRides,
  updateRideStatus, updateDriverLocation, setDriverAvailability, haversine,
} from '../services/firestore';
import { requestLocationPermission, watchPosition, clearWatch } from '../services/location';
import { fetchRoute } from '../services/routing';
import { notifyNewRide } from '../services/notifications';

const YAOUNDE = { latitude: 3.848, longitude: 11.502, latitudeDelta: 0.06, longitudeDelta: 0.06 };

const MAP_STYLE_DARK = [
  { elementType: 'geometry',       stylers: [{ color: '#1a1a2e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#746855' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#515c6d' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

export default function DriverScreen() {
  const { user, signOut } = useAuth();
  const driverId = user?.uid;
  const mapRef   = useRef(null);

  const [isDark, setIsDark]             = useState(true);
  const [isAvailable, setIsAvailable]   = useState(false);
  const [driverCoord, setDriverCoord]   = useState(null);
  const [activeRide, setActiveRide]     = useState(null);
  const [pendingRides, setPendingRides] = useState([]);
  const [routeCoords, setRouteCoords]   = useState([]);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState(null);

  const locationSubRef     = useRef(null);
  const pendingUnsubRef    = useRef(null);
  const activeRideUnsubRef = useRef(null);
  const prevRideCountRef   = useRef(0);
  // Ref stable pour éviter de relancer le watcher GPS à chaque changement d'état
  const isAvailableRef     = useRef(isAvailable);

  // ─── Pulse animation (attente courses) ───────────────────────────────────
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (isAvailable && !activeRide) {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.15, duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1,    duration: 800, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        ])
      );
      anim.start();
      return () => anim.stop();
    }
    pulse.setValue(1);
  }, [isAvailable, activeRide]);

  // Garde le ref synchronisé sans relancer le watcher GPS
  useEffect(() => { isAvailableRef.current = isAvailable; }, [isAvailable]);

  // ─── GPS continu — démarre une seule fois, ref stable pour éviter redémarrages
  useEffect(() => {
    (async () => {
      const granted = await requestLocationPermission();
      if (!granted) {
        setError('Permission GPS refusée. Activez la localisation dans les paramètres.');
        return;
      }
      locationSubRef.current = watchPosition(
        ({ latitude, longitude }) => {
          setDriverCoord({ latitude, longitude });
          if (isAvailableRef.current) {
            updateDriverLocation(driverId, latitude, longitude).catch(() => {});
          }
        },
        () => setError('Signal GPS faible. Déplacez-vous vers une zone dégagée.')
      );
    })();
    return () => { if (locationSubRef.current != null) clearWatch(locationSubRef.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Course active ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!driverId) return;
    const unsub = listenToDriverActiveRide(driverId, (ride) => {
      setActiveRide(ride);
      if (ride) { pendingUnsubRef.current?.(); setPendingRides([]); }
    });
    activeRideUnsubRef.current = unsub;
    return () => unsub();
  }, [driverId]);

  // ─── Courses en attente + notification ───────────────────────────────────
  useEffect(() => {
    if (isAvailable && !activeRide) {
      pendingUnsubRef.current = listenToPendingRides((rides) => {
        const nearby = rides
          .filter(r => !driverCoord || haversine(driverCoord.latitude, driverCoord.longitude, r.originLat, r.originLng) <= 10)
          .map(r => ({
            ...r,
            distanceToPickup: driverCoord
              ? haversine(driverCoord.latitude, driverCoord.longitude, r.originLat, r.originLng)
              : null,
          }))
          .sort((a, b) => (a.distanceToPickup || 99) - (b.distanceToPickup || 99));
        setPendingRides(nearby);

        // Notification si nouvelle course
        if (nearby.length > prevRideCountRef.current && nearby.length > 0) {
          notifyNewRide(nearby[0]).catch(() => {});
        }
        prevRideCountRef.current = nearby.length;
      });
    } else {
      pendingUnsubRef.current?.();
      pendingUnsubRef.current = null;
      setPendingRides([]);
    }
    return () => pendingUnsubRef.current?.();
  }, [isAvailable, activeRide]);

  // ─── Tracé route ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!activeRide || !driverCoord) { setRouteCoords([]); return; }
    const target = activeRide.status === 'in_progress'
      ? { lat: activeRide.destLat,   lng: activeRide.destLng   }
      : { lat: activeRide.originLat, lng: activeRide.originLng };
    fetchRoute({ lat: driverCoord.latitude, lng: driverCoord.longitude }, target)
      .then(r => {
        setRouteCoords(r.coords);
        mapRef.current?.fitToCoordinates(
          [{ latitude: driverCoord.latitude, longitude: driverCoord.longitude }, { latitude: target.lat, longitude: target.lng }],
          { edgePadding: { top: 140, right: 50, bottom: 320, left: 50 }, animated: true }
        );
      });
  }, [activeRide?.id, activeRide?.status]);

  // ─── Centrage auto sur driver ─────────────────────────────────────────────
  useEffect(() => {
    if (!driverCoord || activeRide) return;
    mapRef.current?.animateToRegion({ ...driverCoord, latitudeDelta: 0.04, longitudeDelta: 0.04 }, 600);
  }, [driverCoord?.latitude, driverCoord?.longitude]);

  // ─── Disponibilité ────────────────────────────────────────────────────────
  const toggleAvailability = () => {
    setError(null);
    const next = !isAvailable;
    setIsAvailable(next); // mise à jour UI immédiate (optimiste)
    setDriverAvailability(driverId, next).catch(e => {
      setIsAvailable(!next); // revert si erreur
      const msg = (e.code || '').includes('unavailable') || (e.message || '').includes('offline')
        ? 'Hors ligne. Vérifiez votre connexion internet.'
        : (e.message || 'Erreur de connexion.');
      setError(msg);
    });
    if (driverCoord && next) {
      updateDriverLocation(driverId, driverCoord.latitude, driverCoord.longitude).catch(() => {});
    }
  };

  const handleAccept = async (rideId) => {
    setLoading(true); setError(null);
    try { await acceptRide(rideId, driverId); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const handleStatus = (newStatus) => {
    const labels = { in_progress: 'démarrer la course', completed: 'terminer la course' };
    Alert.alert('Confirmation', `Voulez-vous ${labels[newStatus]} ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Confirmer', onPress: async () => {
        try { await updateRideStatus(activeRide.id, newStatus, driverId, 'driver'); }
        catch (e) { setError(e.message); }
      }},
    ]);
  };

  return (
    <View style={styles.container}>
      {/* ── Carte ── */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        customMapStyle={isDark ? MAP_STYLE_DARK : []}
        initialRegion={driverCoord ? { ...driverCoord, latitudeDelta: 0.04, longitudeDelta: 0.04 } : YAOUNDE}
      >

        {routeCoords.length > 0 && (
          <Polyline
            coordinates={routeCoords}
            strokeColor={activeRide?.status === 'in_progress' ? '#4CAF50' : '#2196F3'}
            strokeWidth={5}
          />
        )}
        {driverCoord && (
          <Marker coordinate={driverCoord} title="Ma position">
            <View style={styles.carMarker}><Text style={{ fontSize: 30 }}>🚗</Text></View>
          </Marker>
        )}
        {activeRide && activeRide.status !== 'in_progress' && (
          <Marker coordinate={{ latitude: activeRide.originLat, longitude: activeRide.originLng }} title="Client">
            <View style={styles.clientMarker}><Text style={{ fontSize: 26 }}>👤</Text></View>
          </Marker>
        )}
        {activeRide?.status === 'in_progress' && (
          <Marker coordinate={{ latitude: activeRide.destLat, longitude: activeRide.destLng }} title="Destination">
            <View style={styles.destMarker}><Text style={{ fontSize: 24 }}>🏁</Text></View>
          </Marker>
        )}
        {!activeRide && pendingRides.map(r => (
          <Marker key={r.id} coordinate={{ latitude: r.originLat, longitude: r.originLng }}>
            <View style={styles.pendingMarker}><Text style={{ fontSize: 18 }}>📍</Text></View>
          </Marker>
        ))}
      </MapView>

      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>🚗 Yango Driver</Text>
          <Text style={styles.headerSub}>Bonjour, {user?.name?.split(' ')[0]}</Text>
        </View>
        <View style={styles.headerActions}>
          {/* Toggle carte sombre/claire */}
          <TouchableOpacity style={styles.mapToggle} onPress={() => setIsDark(d => !d)}>
            <Text style={{ fontSize: 18 }}>{isDark ? '☀️' : '🌙'}</Text>
          </TouchableOpacity>
          <View style={[styles.statusDot, { backgroundColor: isAvailable ? '#4CAF50' : '#666' }]} />
          <TouchableOpacity onPress={signOut} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Déco</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Bannière erreur ── */}
      {error && (
        <TouchableOpacity style={styles.errorBanner} onPress={() => setError(null)} activeOpacity={0.8}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <Text style={styles.errorDismiss}>✕</Text>
        </TouchableOpacity>
      )}

      {/* ── Carte basse ── */}
      <View style={[styles.bottomCard, isDark && styles.bottomCardDark]}>

        {/* Pas de course active */}
        {!activeRide && (
          <>
            <View style={styles.availRow}>
              <View>
                <Text style={[styles.availStatus, isDark && styles.textLight]}>
                  {isAvailable ? '🟢 En ligne' : '🔴 Hors ligne'}
                </Text>
                <Text style={styles.availSub}>
                  {driverCoord
                    ? `GPS · ${driverCoord.latitude.toFixed(4)}, ${driverCoord.longitude.toFixed(4)}`
                    : 'Localisation en cours...'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.toggleBtn, isAvailable && styles.toggleBtnActive]}
                onPress={toggleAvailability}
              >
                <Text style={styles.toggleBtnText}>{isAvailable ? '⏸ Pause' : '▶ Démarrer'}</Text>
              </TouchableOpacity>
            </View>

            {isAvailable && (
              <>
                <Text style={[styles.sectionTitle, isDark && styles.textLight]}>
                  Courses à proximité {pendingRides.length > 0 ? `(${pendingRides.length})` : ''}
                </Text>

                {pendingRides.length === 0 ? (
                  <View style={styles.waitingBox}>
                    <Animated.View style={{ transform: [{ scale: pulse }] }}>
                      <Text style={{ fontSize: 36 }}>📡</Text>
                    </Animated.View>
                    <Text style={styles.waitingText}>En attente de courses...</Text>
                    <ActivityIndicator color="#FF6B00" style={{ marginTop: 4 }} />
                  </View>
                ) : (
                  <ScrollView style={{ maxHeight: 200 }} showsVerticalScrollIndicator={false}>
                    {pendingRides.map(item => (
                      <View key={item.id} style={[styles.rideCard, isDark && styles.rideCardDark]}>
                        <View style={styles.rideCardTop}>
                          <Text style={[styles.rideCardDist, isDark && styles.textLight]}>
                            🚗 {item.distanceToPickup != null ? `${item.distanceToPickup.toFixed(1)} km` : '?'} de vous
                          </Text>
                          <Text style={styles.rideCardPrice}>
                            {item.estimatedPrice ? `${item.estimatedPrice.toLocaleString()} FCFA` : '—'}
                          </Text>
                        </View>
                        <Text style={[styles.rideAddr, isDark && styles.textLight]} numberOfLines={1}>📍 {item.originAddress || 'Départ'}</Text>
                        <Text style={[styles.rideAddr, isDark && styles.textLight]} numberOfLines={1}>🏁 {item.destAddress || 'Destination'}</Text>
                        {item.estimatedDistance != null && (
                          <Text style={styles.rideMeta}>
                            {item.estimatedDistance.toFixed(1)} km · {item.estimatedDuration} min
                          </Text>
                        )}
                        <TouchableOpacity
                          style={[styles.acceptBtn, loading && styles.btnDisabled]}
                          onPress={() => handleAccept(item.id)}
                          disabled={loading}
                        >
                          {loading
                            ? <ActivityIndicator color="#fff" size="small" />
                            : <Text style={styles.acceptBtnText}>✓ Accepter cette course</Text>
                          }
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                )}
              </>
            )}

            {!isAvailable && (
              <Text style={styles.offlineHint}>Appuyez sur "Démarrer" pour recevoir des courses.</Text>
            )}
          </>
        )}

        {/* Course active */}
        {activeRide && (
          <View>
            <Text style={[styles.activeTitle, isDark && styles.textLight]}>
              {activeRide.status === 'accepted'     ? '🔵 En route vers le client'
               : activeRide.status === 'in_progress' ? '🟢 Course en cours'
               : '✅ Course terminée'}
            </Text>
            <Text style={[styles.rideAddr, isDark && styles.textLight]} numberOfLines={1}>📍 {activeRide.originAddress}</Text>
            <View style={styles.routeBar} />
            <Text style={[styles.rideAddr, isDark && styles.textLight]} numberOfLines={1}>🏁 {activeRide.destAddress}</Text>

            {activeRide.estimatedPrice != null && (
              <View style={styles.priceRow}>
                <Text style={styles.priceText}>
                  💰 {activeRide.estimatedPrice.toLocaleString()} FCFA
                  {activeRide.estimatedDistance ? `  ·  ${activeRide.estimatedDistance.toFixed(1)} km` : ''}
                </Text>
              </View>
            )}

            <View style={{ gap: 8, marginTop: 12 }}>
              {activeRide.status === 'accepted' && (
                <TouchableOpacity style={styles.startBtn} onPress={() => handleStatus('in_progress')}>
                  <Text style={styles.actionBtnText}>▶ Démarrer la course</Text>
                </TouchableOpacity>
              )}
              {activeRide.status === 'in_progress' && (
                <TouchableOpacity style={styles.finishBtn} onPress={() => handleStatus('completed')}>
                  <Text style={styles.actionBtnText}>✓ Terminer la course</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 44, paddingBottom: 12,
    backgroundColor: 'rgba(26,26,46,0.92)', zIndex: 20, elevation: 8,
  },
  headerTitle: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  headerSub:   { color: 'rgba(255,255,255,0.65)', fontSize: 11 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mapToggle:   { backgroundColor: 'rgba(255,255,255,0.12)', padding: 8, borderRadius: 20 },
  statusDot:   { width: 10, height: 10, borderRadius: 5 },
  logoutBtn:   { backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14 },
  logoutText:  { color: '#fff', fontSize: 12 },

  errorBanner: {
    position: 'absolute', top: 100, left: 16, right: 16,
    backgroundColor: '#B71C1C', borderRadius: 12, padding: 12,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    zIndex: 30, elevation: 15,
  },
  errorText:    { color: '#fff', fontSize: 13, flex: 1 },
  errorDismiss: { color: '#fff', fontSize: 16, marginLeft: 8 },

  bottomCard: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 36, maxHeight: '55%',
    zIndex: 20, elevation: 12,
  },
  bottomCardDark: { backgroundColor: '#1E1E2E' },

  availRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  availStatus:   { fontSize: 15, fontWeight: 'bold', color: '#333' },
  availSub:      { fontSize: 11, color: '#aaa', marginTop: 3 },
  toggleBtn:     { backgroundColor: '#4CAF50', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  toggleBtnActive: { backgroundColor: '#E53935' },
  toggleBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },

  sectionTitle: { fontSize: 14, fontWeight: '600', color: '#555', marginBottom: 10 },
  offlineHint:  { color: '#aaa', fontSize: 13, textAlign: 'center', marginTop: 8 },

  waitingBox:  { alignItems: 'center', paddingVertical: 20, gap: 10 },
  waitingText: { color: '#888', fontSize: 14 },

  rideCard:    { backgroundColor: '#F8F8F8', borderRadius: 14, padding: 14, marginBottom: 10 },
  rideCardDark:{ backgroundColor: '#2A2A3E' },
  rideCardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  rideCardDist:{ fontSize: 13, fontWeight: '600', color: '#555' },
  rideCardPrice: { fontSize: 14, fontWeight: 'bold', color: '#FF6B00' },
  rideAddr:    { fontSize: 13, color: '#444', marginVertical: 2 },
  rideMeta:    { fontSize: 12, color: '#aaa', marginTop: 4 },
  acceptBtn:   { backgroundColor: '#FF6B00', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 10 },
  acceptBtnText: { color: '#fff', fontWeight: 'bold' },
  btnDisabled: { opacity: 0.6 },

  activeTitle: { fontSize: 15, fontWeight: 'bold', color: '#333', marginBottom: 12 },
  routeBar:    { height: 1, backgroundColor: '#EEE', marginVertical: 6, marginLeft: 20 },
  priceRow:    { backgroundColor: '#FFF3E0', borderRadius: 10, padding: 10, marginTop: 10 },
  priceText:   { color: '#FF6B00', fontWeight: 'bold', fontSize: 15 },
  startBtn:    { backgroundColor: '#2196F3', padding: 14, borderRadius: 12, alignItems: 'center' },
  finishBtn:   { backgroundColor: '#4CAF50', padding: 14, borderRadius: 12, alignItems: 'center' },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  carMarker:    { backgroundColor: '#fff', borderRadius: 22, padding: 4, elevation: 6 },
  clientMarker: { backgroundColor: '#E3F2FD', borderRadius: 20, padding: 4, borderWidth: 2, borderColor: '#2196F3' },
  destMarker:   { backgroundColor: '#E8F5E9', borderRadius: 20, padding: 4, borderWidth: 2, borderColor: '#4CAF50' },
  pendingMarker:{ backgroundColor: '#FFF3E0', borderRadius: 16, padding: 3, borderWidth: 1, borderColor: '#FF6B00' },

  textLight: { color: '#E0E0E0' },
});
