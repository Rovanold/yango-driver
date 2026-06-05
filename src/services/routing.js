import axios from 'axios';

// ─── Géocodage inverse (lat/lng → nom du lieu) ────────────────────────────────
export const reverseGeocode = async (lat, lng) => {
  try {
    const { data } = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { lat, lon: lng, format: 'json', 'accept-language': 'fr' },
      headers: { 'User-Agent': 'YangoDriver/1.0' },
      timeout: 5000,
    });
    return data.display_name?.split(',').slice(0, 2).join(',').trim()
      || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
};

// ─── Calcul d'itinéraire via OSRM ────────────────────────────────────────────
export const fetchRoute = async (from, to) => {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const { data } = await axios.get(url, { timeout: 8000 });
    if (data.routes?.length > 0) {
      const route = data.routes[0];
      const coords = route.geometry.coordinates.map(([lng, lat]) => ({
        latitude: lat,
        longitude: lng,
      }));
      return {
        coords,
        distance: route.distance / 1000,
        duration: Math.round(route.duration / 60),
      };
    }
  } catch {
    // fallback ligne droite
  }

  const dist = haversine(from.lat, from.lng, to.lat, to.lng);
  return {
    coords: [
      { latitude: from.lat, longitude: from.lng },
      { latitude: to.lat,   longitude: to.lng   },
    ],
    distance: dist,
    duration: Math.round((dist / 30) * 60),
  };
};

const haversine = (lat1, lng1, lat2, lng2) => {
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
