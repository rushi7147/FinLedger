import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('finledger_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const currentPath = window.location.pathname;
      if (!['/login', '/register', '/forgot-password', '/reset-password'].includes(currentPath)) {
        localStorage.removeItem('finledger_token');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export async function initiatePendingPaymentKeepalive(payload) {
  const baseUrl = String(API_BASE_URL || '/api').replace(/\/+$/, '');
  const token = localStorage.getItem('finledger_token');

  const response = await fetch(`${baseUrl}/payments/initiate`, {
    method: 'POST',
    keepalive: true,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.message || 'Could not save pending UPI payment');
    err.response = { status: response.status, data };
    throw err;
  }
  return data;
}

export default api;
