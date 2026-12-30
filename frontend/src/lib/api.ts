import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token from current browser session
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('access_token') || useAuthStore.getState().token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let isHandlingUnauthorized = false;

// Handle 401 → clear session and redirect to the right login portal
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const reqUrl = String(error.config?.url || '');
    if (error.response?.status === 401 && !reqUrl.includes('/auth/login') && !reqUrl.includes('/auth/register') && !reqUrl.includes('/auth/google')) {
      const prevRole = useAuthStore.getState().user?.role;
      useAuthStore.getState().clearAuth();
      const loginPath =
        prevRole === 'admin'
          ? '/admin/login'
          : prevRole === 'recruiter'
          ? '/login/recruiter'
          : '/login/candidate';
      if (!isHandlingUnauthorized && window.location.pathname !== loginPath && window.location.pathname !== '/') {
        isHandlingUnauthorized = true;
        window.location.replace(loginPath);
      }
    }
    return Promise.reject(error);
  }
);

export default api;

