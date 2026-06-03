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
  return true; // iOS : géré via Info.plist
};

// ─── Position actuelle ────────────────────────────────────────────────────────
export const getCurrentPosition = () =>
  new Promise((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position => resolve(position.coords),
      error    => reject(error),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );
  });

// ─── Suivi continu ────────────────────────────────────────────────────────────
export const watchPosition = (onPosition, onError) =>
  Geolocation.watchPosition(
    position => onPosition(position.coords),
    error    => onError?.(error),
    { enableHighAccuracy: true, distanceFilter: 10, interval: 5000, fastestInterval: 2000 }
  );

export const clearWatch = (watchId) => Geolocation.clearWatch(watchId);
