import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { User } from '../types';

function clearLegacyLocalStorageAuth() {
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    localStorage.removeItem('smarthire-auth');
  } catch { }
}

// Clear any legacy persistent localStorage sessions once on load
clearLegacyLocalStorageAuth();

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  setAuth: (user: User, token: string) => void;
  setUser: (user: User) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      setAuth: (user, token) => {
        clearLegacyLocalStorageAuth();
        sessionStorage.setItem('access_token', token);
        set({ user, token, isAuthenticated: true });
      },
      setUser: (user) => set({ user }),
      clearAuth: () => {
        clearLegacyLocalStorageAuth();
        try {
          sessionStorage.removeItem('access_token');
          sessionStorage.removeItem('user');
          sessionStorage.removeItem('smarthire-auth');
        } catch { }
        set({ user: null, token: null, isAuthenticated: false });
      },
    }),
    {
      name: 'smarthire-auth',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ user: state.user, token: state.token, isAuthenticated: state.isAuthenticated }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const storedToken = sessionStorage.getItem('access_token');
        if (state.isAuthenticated && (!storedToken || !state.token || !state.user)) {
          state.clearAuth();
        }
      },
    }
  )
);

