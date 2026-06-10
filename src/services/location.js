import Geolocation from 'react-native-geolocation-service';
import { PermissionsAndroid, Platform } from 'react-native';

// ─── Demander la permission de localisation ───────────────────────────────────
export const requestLocationPermission = async () => {
  if (Platform.OS === 'android') {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      {
        title: 'Permission de localisation',
        message: 'Yango a besoin de votre position pour vous trouver un chauffeur.',
        buttonPositive: 'Autoriser',
        buttonNegative: 'Refuser',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  }
  return true;
};

// ─── Position actuelle ────────────────────────────────────────────────────────
// Essaie GPS haute précision, retombe sur réseau si timeout (utile sur émulateur)
export const getCurrentPosition = () =>
  new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => resolve(position.coords),
      () => {
        Geolocation.getCurrentPosition(
          position => resolve(position.coords),
          error    => reject(error),
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  });

// ─── Suivi continu ────────────────────────────────────────────────────────────
export const watchPosition = (onPosition, onError) =>
  Geolocation.watchPosition(
    position => onPosition(position.coords),
    error    => onError?.(error),
    { enableHighAccuracy: true, distanceFilter: 0, interval: 3000, fastestInterval: 1000 }
  );

export const clearWatch = (watchId) => Geolocation.clearWatch(watchId);
