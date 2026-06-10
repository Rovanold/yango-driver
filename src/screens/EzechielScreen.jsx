import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  ScrollView, Linking, Alert,
} from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import axios from 'axios';
import { requestLocationPermission, getCurrentPosition } from '../services/location';
import { fetchRoute } from '../services/routing';
import { haversine } from '../services/firestore';

const YAOUNDE = { latitude: 3.848, longitude: 11.502, latitudeDelta: 0.08, longitudeDelta: 0.08 };

const MAP_STYLE_DARK = [
  { elementType: 'geometry',       stylers: [{ color: '#1a1a2e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#746855' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

export default function EzechielScreen() {
  const mapRef = useRef(null);

  const [position, setPosition]       = useState(null);
  const [hospitals, setHospitals]     = useState([]);
  const [selected, setSelected]       = useState(null);
  const [routeCoords, setRouteCoords] = useState([]);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState(null);
  const [routeInfo, setRouteInfo]     = useState(null);

  // ─── Chargement position + hôpitaux ──────────────────────────────────────
  useEffect(() => {
    loadHospitals();
  }, []);

  const loadHospitals = async () => {
    setLoading(true); setError(null);
    try {
      const granted = await requestLocationPermission();
      if (!granted) {
        setError('Permission GPS requise pour trouver les hôpitaux à proximité.');
        setLoading(false);
        return;
      }
      const coords = await getCurrentPosition();
      const { latitude: lat, longitude: lng } = coords;
      setPosition({ latitude: lat, longitude: lng });

      mapRef.current?.animateToRegion(
        { latitude: lat, longitude: lng, latitudeDelta: 0.06, longitudeDelta: 0.06 },
        600
      );

      const results = await fetchNearbyHospitals(lat, lng);

      if (results.length === 0) {
        setError('Aucun hôpital trouvé dans un rayon de 10 km.');
        setLoading(false);
        return;
      }

      // Trier par distance
      const withDist = results.map(h => ({
        ...h,
        distance: haversine(lat, lng, h.lat, h.lng),
      })).sort((a, b) => a.distance - b.distance);

      setHospitals(withDist);

      // Afficher tous les points sur la carte
      const allCoords = [
        { latitude: lat, longitude: lng },
        ...withDist.slice(0, 5).map(h => ({ latitude: h.lat, longitude: h.lng })),
      ];
      mapRef.current?.fitToCoordinates(allCoords, {
        edgePadding: { top: 120, right: 50, bottom: 280, left: 50 }, animated: true,
      });

      // Sélectionner le plus proche et calculer l'itinéraire
      selectHospital(withDist[0], { latitude: lat, longitude: lng });
    } catch (e) {
      const msg = (e?.code === 1 || String(e?.message).includes('denied'))
        ? 'Permission GPS refusée. Activez la localisation dans les paramètres.'
        : 'Impossible de récupérer votre position. Vérifiez que le GPS est activé.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const selectHospital = async (hospital, fromCoord) => {
    setSelected(hospital);
    const from = fromCoord || position;
    if (!from) return;
    try {
      const r = await fetchRoute(
        { lat: from.latitude, lng: from.longitude },
        { lat: hospital.lat, lng: hospital.lng }
      );
      setRouteCoords(r.coords);
      setRouteInfo({ distance: r.distance, duration: r.duration });
      mapRef.current?.fitToCoordinates(
        [
          { latitude: from.latitude,  longitude: from.longitude  },
          { latitude: hospital.lat,   longitude: hospital.lng    },
        ],
        { edgePadding: { top: 120, right: 50, bottom: 340, left: 50 }, animated: true }
      );
    } catch {
      setRouteCoords([]);
      setRouteInfo(null);
    }
  };

  const openNavigation = () => {
    if (!selected) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${selected.lat},${selected.lng}&travelmode=driving`;
    Linking.openURL(url).catch(() =>
      Alert.alert('Erreur', "Impossible d'ouvrir Google Maps.")
    );
  };

  const callEmergency = () => {
    Alert.alert('Urgences', 'Appeler le 15 (SAMU) ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Appeler', onPress: () => Linking.openURL('tel:15') },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* ── Carte ── */}
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        customMapStyle={MAP_STYLE_DARK}
        initialRegion={position ? { ...position, latitudeDelta: 0.06, longitudeDelta: 0.06 } : YAOUNDE}
      >

        {routeCoords.length > 0 && (
          <Polyline coordinates={routeCoords} strokeColor="#E53935" strokeWidth={5} />
        )}

        {position && (
          <Marker coordinate={position} title="Ma position">
            <View style={styles.myMarker}><Text style={{ fontSize: 28 }}>📍</Text></View>
          </Marker>
        )}

        {hospitals.map(h => (
          <Marker
            key={h.id}
            coordinate={{ latitude: h.lat, longitude: h.lng }}
            title={h.name}
            onPress={() => selectHospital(h, position)}
          >
            <View style={[styles.hospMarker, selected?.id === h.id && styles.hospMarkerSelected]}>
              <Text style={{ fontSize: selected?.id === h.id ? 28 : 22 }}>🏥</Text>
            </View>
          </Marker>
        ))}
      </MapView>

      {/* ── Header ── */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🚨 Urgences — Ezechiel</Text>
        <TouchableOpacity style={styles.callBtn} onPress={callEmergency}>
          <Text style={styles.callBtnText}>📞 SAMU</Text>
        </TouchableOpacity>
      </View>

      {/* ── Chargement ── */}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#E53935" />
          <Text style={styles.loadingText}>Recherche des hôpitaux...</Text>
        </View>
      )}

      {/* ── Erreur ── */}
      {error && !loading && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={loadHospitals}>
            <Text style={styles.retryText}>Réessayer</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── Carte basse ── */}
      {!loading && hospitals.length > 0 && (
        <View style={styles.bottomCard}>
          {selected && routeInfo && (
            <View style={styles.selectedInfo}>
              <Text style={styles.selectedName} numberOfLines={1}>🏥 {selected.name}</Text>
              <View style={styles.selectedMeta}>
                <Text style={styles.metaBadge}>📏 {selected.distance.toFixed(1)} km</Text>
                <Text style={styles.metaBadge}>⏱ {routeInfo.duration} min</Text>
              </View>
              <TouchableOpacity style={styles.navBtn} onPress={openNavigation}>
                <Text style={styles.navBtnText}>🗺 Lancer l'itinéraire</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={styles.listTitle}>
            Hôpitaux à proximité ({hospitals.length})
          </Text>
          <ScrollView style={{ maxHeight: 160 }} showsVerticalScrollIndicator={false}>
            {hospitals.map(h => (
              <TouchableOpacity
                key={h.id}
                style={[styles.hospItem, selected?.id === h.id && styles.hospItemSelected]}
                onPress={() => selectHospital(h, position)}
              >
                <Text style={styles.hospItemName} numberOfLines={1}>{h.name}</Text>
                <Text style={styles.hospItemDist}>{h.distance.toFixed(1)} km</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// ─── Overpass API : hôpitaux proches ─────────────────────────────────────────
async function fetchNearbyHospitals(lat, lng, radiusM = 10000) {
  const query = `[out:json][timeout:25];(node["amenity"~"hospital|clinic"](around:${radiusM},${lat},${lng});way["amenity"~"hospital|clinic"](around:${radiusM},${lat},${lng}););out center;`;
  const { data } = await axios.post(
    'https://overpass-api.de/api/interpreter',
    `data=${encodeURIComponent(query)}`,
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 12000 }
  );
  return (data.elements || [])
    .filter(e => e.lat || e.center)
    .map(e => ({
      id: String(e.id),
      name: e.tags?.name || e.tags?.['name:fr'] || 'Hôpital',
      lat:  e.lat  ?? e.center?.lat,
      lng:  e.lon  ?? e.center?.lon,
    }));
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 44, paddingBottom: 12,
    backgroundColor: 'rgba(183,28,28,0.92)', zIndex: 20, elevation: 8,
  },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  callBtn:     { backgroundColor: '#fff', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  callBtnText: { color: '#B71C1C', fontWeight: 'bold', fontSize: 13 },

  loadingOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', zIndex: 25,
  },
  loadingText: { color: '#fff', marginTop: 12, fontSize: 15 },

  errorBox: {
    position: 'absolute', top: 110, left: 20, right: 20,
    backgroundColor: '#B71C1C', borderRadius: 14, padding: 16, alignItems: 'center', zIndex: 25,
  },
  errorText:  { color: '#fff', fontSize: 14, textAlign: 'center', marginBottom: 12 },
  retryBtn:   { backgroundColor: '#fff', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 },
  retryText:  { color: '#B71C1C', fontWeight: 'bold' },

  bottomCard: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#1E1E2E', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 36,
    zIndex: 20, elevation: 12,
  },

  selectedInfo:  { marginBottom: 16 },
  selectedName:  { color: '#fff', fontSize: 15, fontWeight: 'bold', marginBottom: 8 },
  selectedMeta:  { flexDirection: 'row', gap: 10, marginBottom: 10 },
  metaBadge:     { backgroundColor: '#2A2A3E', color: '#ccc', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, fontSize: 13 },
  navBtn:        { backgroundColor: '#E53935', padding: 13, borderRadius: 12, alignItems: 'center' },
  navBtnText:    { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  listTitle: { color: '#aaa', fontSize: 13, fontWeight: '600', marginBottom: 8 },
  hospItem:  {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#2A2A3E',
  },
  hospItemSelected:{ backgroundColor: 'rgba(229,57,53,0.12)', borderRadius: 8, paddingHorizontal: 8 },
  hospItemName:    { color: '#ddd', fontSize: 13, flex: 1 },
  hospItemDist:    { color: '#E53935', fontWeight: 'bold', fontSize: 13, marginLeft: 8 },

  myMarker:         { backgroundColor: '#fff', borderRadius: 20, padding: 4, elevation: 6 },
  hospMarker:       { backgroundColor: 'rgba(229,57,53,0.15)', borderRadius: 20, padding: 4, borderWidth: 1, borderColor: '#E53935' },
  hospMarkerSelected: { backgroundColor: '#E53935', borderRadius: 22, padding: 5, elevation: 8 },
});
