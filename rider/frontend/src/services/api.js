import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_BASE_URL || 'http://localhost:4000';
export const RIDER_TOKEN_KEY = 'rideflow_rider_token';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 6000,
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
    const res = await axios.get(`${API_BASE_URL}/health`, { timeout: 2200 });
    return res.data?.status === 'ok';
  } catch {
    return false;
  }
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
  cancelRide: (rideId, reason) => apiClient.post('/rides/cancel', { rideId, reason }),
  rateRide: (payload) => apiClient.post('/rides/rate', payload),
  sendMessage: (rideId, text) => apiClient.post(`/rides/${rideId}/message`, { text }),
};
