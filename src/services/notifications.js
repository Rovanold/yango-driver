import notifee, { AndroidImportance, AndroidStyle } from '@notifee/react-native';

// ─── Initialisation (à appeler au démarrage de l'app) ─────────────────────────
export const setupNotifications = async () => {
  try {
    await notifee.requestPermission();
    await notifee.createChannel({
      id: 'yango_rides',
      name: 'Nouvelles courses',
      importance: AndroidImportance.HIGH,
      vibration: true,
      sound: 'default',
    });
    await notifee.createChannel({
      id: 'yango_system',
      name: 'Système',
      importance: AndroidImportance.DEFAULT,
    });
  } catch {
    // Silencieux si notifications non disponibles
  }
};

// ─── Nouvelle course disponible ───────────────────────────────────────────────
export const notifyNewRide = async (ride) => {
  try {
    await notifee.displayNotification({
      title: '🚗 Nouvelle course disponible !',
      body: [
        ride.estimatedPrice ? `${ride.estimatedPrice.toLocaleString()} FCFA` : '',
        ride.estimatedDistance ? `${ride.estimatedDistance.toFixed(1)} km` : '',
        ride.originAddress ? `Depuis : ${ride.originAddress}` : '',
      ].filter(Boolean).join('  ·  '),
      android: {
        channelId: 'yango_rides',
        importance: AndroidImportance.HIGH,
        pressAction: { id: 'default' },
        style: {
          type: AndroidStyle.BIGTEXT,
          text: `Départ : ${ride.originAddress || '—'}\nDestination : ${ride.destAddress || '—'}`,
        },
        color: '#FF6B00',
        smallIcon: 'ic_launcher',
      },
    });
  } catch {
    // Silencieux
  }
};

// ─── Cours acceptée ───────────────────────────────────────────────────────────
export const notifyRideAccepted = async () => {
  try {
    await notifee.displayNotification({
      title: '✅ Course acceptée',
      body: 'Votre course a été acceptée par un chauffeur.',
      android: { channelId: 'yango_system', importance: AndroidImportance.DEFAULT },
    });
  } catch {}
};

// ─── Annuler toutes les notifications ────────────────────────────────────────
export const cancelAllNotifications = async () => {
  try { await notifee.cancelAllNotifications(); } catch {}
};
