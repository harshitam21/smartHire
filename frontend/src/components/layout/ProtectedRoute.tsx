import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import type { User, UserRole } from '../../types';
import LoadingSpinner from '../ui/LoadingSpinner';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

function loginPathFor(roles?: UserRole[]): string {
  if (roles?.length === 1) {
    if (roles[0] === 'admin') return '/admin/login';
    if (roles[0] === 'recruiter') return '/login/recruiter';
  }
  return '/login/candidate';
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, user, token, setUser, clearAuth } = useAuthStore();
  const [verifying, setVerifying] = useState(Boolean(isAuthenticated && token));

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setVerifying(false);
      return;
    }
    let cancelled = false;
    api
      .get<User>('/auth/me')
      .then(({ data }) => {
        if (!cancelled) setUser(data);
      })
      .catch(() => {
        if (!cancelled) clearAuth();
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!isAuthenticated || !user || !token) {
    return <Navigate to={loginPathFor(allowedRoles)} replace />;
  }

  if (verifying) {
    return <LoadingSpinner label="Verifying session..." minHeight="min-h-screen" />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    const redirectMap: Record<UserRole, string> = {
      candidate: '/candidate/dashboard',
      recruiter: '/recruiter/dashboard',
      admin: '/admin/dashboard',
    };
    return <Navigate to={redirectMap[user.role]} replace />;
  }

  return <>{children}</>;
}

