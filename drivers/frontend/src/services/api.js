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
export const RIDER_APP_URL = resolveHostUrl(import.meta.env.VITE_RIDER_APP_URL, 5173);
export const CAPTAIN_TOKEN_KEY = 'rideflow_captain_token';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 7000,
  withCredentials: true,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(CAPTAIN_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getCaptainToken = () => localStorage.getItem(CAPTAIN_TOKEN_KEY);
export const setCaptainToken = (token) => {
  if (token) localStorage.setItem(CAPTAIN_TOKEN_KEY, token);
  else localStorage.removeItem(CAPTAIN_TOKEN_KEY);
};

export const captainApi = {
  health: () => axios.get(`${API_BASE_URL}/health`, { timeout: 2500 }),
  register: (payload) => apiClient.post('/captains/register', payload),
  login: (payload) => apiClient.post('/captains/login', payload),
  logout: () => apiClient.get('/captains/logout'),
  getProfile: () => apiClient.get('/captains/profile'),
  updateProfile: (payload) => apiClient.patch('/captains/profile', payload),
  changePassword: (payload) => apiClient.post('/captains/change-password', payload),
  updateDocuments: (key, number) => apiClient.patch('/captains/documents', { key, number }),
  setStatus: (status) => apiClient.patch('/captains/status', { status }),
  updateLocation: (payload) => apiClient.patch('/captains/location', payload),
  getPendingRides: () => apiClient.get('/captains/pending-rides'),
  getActiveRide: () => apiClient.get('/captains/active-ride'),
  getHistory: () => apiClient.get('/captains/history'),
  getEarnings: () => apiClient.get('/captains/earnings'),
  requestPayout: () => apiClient.post('/captains/payout'),
  sendMessage: (rideId, text) => apiClient.post(`/captains/message/${rideId}`, { text }),

  acceptRide: (rideId) => apiClient.post('/rides/confirm', { rideId }),
  markArrived: (rideId) => apiClient.post('/rides/arrived', { rideId }),
  startRide: (rideId, otp) => apiClient.post('/rides/start-ride', { rideId, otp }),
  endRide: (rideId) => apiClient.post('/rides/end-ride', { rideId }),
  cancelRide: (rideId, payload) => apiClient.post('/rides/captain-cancel', { rideId, ...payload }),
  rateRider: (payload) => apiClient.post('/rides/rate-rider', payload),
  getRoute: (from, to) =>
    apiClient.get('/maps/route', {
      params: { fromLat: from[0], fromLng: from[1], toLat: to[0], toLng: to[1] },
      timeout: 5000,
    }),
  getProviderConfig: () => axios.get(`${API_BASE_URL}/maps/config`, { timeout: 2500 }),
};

export function isGoogleMapsConfigured() {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  return Boolean(key && !key.includes('your_') && key.length > 10);
}

export function formatINR(num) {
  return `₹${Number(num || 0).toLocaleString('en-IN')}`;
}

export function buildSmoothRoute(start, end, segments = 18) {
  if (!start || !end) return [];
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const sign = (start[0] + end[1]) % 0.02 > 0.01 ? 1 : -1;
  const midLat = (start[0] + end[0]) / 2 + -dy * 0.14 * sign;
  const midLng = (start[1] + end[1]) / 2 + dx * 0.14 * sign;
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    pts.push([
      inv * inv * start[0] + 2 * inv * t * midLat + t * t * end[0],
      inv * inv * start[1] + 2 * inv * t * midLng + t * t * end[1],
    ]);
  }
  return pts;
}
