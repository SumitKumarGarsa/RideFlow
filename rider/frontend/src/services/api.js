import axios from 'axios';

function resolveHostUrl(envUrl, fallbackPort) {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLan = host && host !== 'localhost' && host !== '127.0.0.1';
    if (isLan && (!envUrl || /localhost|127\.0\.0\.1/.test(envUrl))) {
      return `${window.location.protocol}//${host}:${fallbackPort}`;
    }
  }
  return envUrl || `http://localhost:${fallbackPort}`;
}

export const API_BASE_URL = resolveHostUrl(import.meta.env.VITE_BASE_URL, 4000);
export const DRIVER_APP_URL = resolveHostUrl(import.meta.env.VITE_DRIVER_APP_URL, 5174);
export const RIDER_TOKEN_KEY = 'rideflow_rider_token';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 7000,
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(RIDER_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getStoredRiderToken() {
  return localStorage.getItem(RIDER_TOKEN_KEY);
}

export function setStoredRiderToken(token) {
  if (token) localStorage.setItem(RIDER_TOKEN_KEY, token);
  else localStorage.removeItem(RIDER_TOKEN_KEY);
}

export async function checkBackendHealth() {
  try {
    const res = await axios.get(`${API_BASE_URL}/health`, { timeout: 2500 });
    return {
      ok: res.data?.status === 'ok',
      db: res.data?.database || null,
      mapsApiConfigured: Boolean(res.data?.mapsApiConfigured),
      mapsProvider: res.data?.mapsProvider || 'osm-osrm',
      callingMode: res.data?.callingMode || 'webrtc',
      socketAuth: res.data?.socketAuth || 'jwt',
    };
  } catch {
    return {
      ok: false,
      db: null,
      mapsApiConfigured: false,
      mapsProvider: 'osm-osrm',
      callingMode: 'webrtc',
      socketAuth: 'jwt',
    };
  }
}

export function isGoogleMapsConfigured() {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  return Boolean(key && !key.includes('your_') && key.length > 10);
}

export const riderApi = {
  register: (payload) => apiClient.post('/users/register', payload),
  login: (payload) => apiClient.post('/users/login', payload),
  logout: () => apiClient.get('/users/logout'),
  getProfile: () => apiClient.get('/users/profile'),
  updateProfile: (payload) => apiClient.patch('/users/profile', payload),
  topUpWallet: (amount) => apiClient.post('/users/wallet/topup', { amount }),
  settlePayLater: () => apiClient.post('/users/paylater/settle'),
  togglePass: (active) => apiClient.patch('/users/pass', { active }),
  updateSavedPlaces: (savedPlaces) => apiClient.put('/users/saved-places', { savedPlaces }),
  updateTrustedContacts: (trustedContacts) => apiClient.put('/users/trusted-contacts', { trustedContacts }),
  updatePreferences: (prefs) => apiClient.patch('/users/preferences', prefs),

  createRide: (payload) => apiClient.post('/rides/create', payload),
  getActiveRide: () => apiClient.get('/rides/active'),
  getHistory: () => apiClient.get('/rides/history'),
  getNearbyCaptains: () => axios.get(`${API_BASE_URL}/rides/captains-nearby`),
  cancelRide: (rideId, reason) => apiClient.post('/rides/cancel', { rideId, reason }),
  rateRide: (payload) => apiClient.post('/rides/rate', payload),
  sendMessage: (rideId, text) => apiClient.post(`/rides/${rideId}/message`, { text }),
  triggerSos: (rideId, note) => apiClient.post(`/rides/${rideId}/sos`, { note }),
  createSupportTicket: (rideId, message) => apiClient.post(`/rides/${rideId}/support`, { message }),
  getRoute: (from, to) =>
    apiClient.get('/maps/route', {
      params: { fromLat: from[0], fromLng: from[1], toLat: to[0], toLng: to[1] },
      timeout: 5000,
    }),
  reverseGeocode: (lat, lng) =>
    apiClient.get('/maps/reverse', {
      params: { lat, lng },
      timeout: 4500,
    }),
  getProviderConfig: () => axios.get(`${API_BASE_URL}/maps/config`, { timeout: 2500 }),
};
