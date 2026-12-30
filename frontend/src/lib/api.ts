import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to all requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token') || useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isHandlingUnauthorized = false;

// Handle 401 → clear persisted auth state and return to landing page (except login/auth failures)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const reqUrl = String(error.config?.url || '');
    if (error.response?.status === 401 && !reqUrl.includes('/auth/')) {
      useAuthStore.getState().clearAuth();
      if (!isHandlingUnauthorized && window.location.pathname !== '/') {
        isHandlingUnauthorized = true;
        window.location.replace('/');
      }
    }
    return Promise.reject(error);
  }
);

export default api;

