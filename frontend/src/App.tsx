import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import Layout from './components/layout/Layout';
import ProtectedRoute from './components/layout/ProtectedRoute';

import RegisterPage from './features/auth/pages/RegisterPage';
import RoleLoginPage from './features/auth/pages/RoleLoginPage';
import LandingPage from './features/landing/pages/LandingPage';

import CandidateDashboard from './features/candidate/dashboard/CandidateDashboard';
import ResumeManager from './features/candidate/resume/ResumeManager';
import InterviewList from './features/candidate/interviews/pages/InterviewList';
import InterviewHistoryPage from './features/candidate/history/InterviewHistoryPage';
import CandidateAnalyticsPage from './features/candidate/analytics/CandidateAnalyticsPage';
import RemindersPage from './features/candidate/reminders/RemindersPage';
import ProfileSettingsPage from './features/candidate/profile/ProfileSettingsPage';
import PreFlightCheck from './features/candidate/preflight/PreFlightCheck';
import InterviewRoom from './features/candidate/interviews/pages/InterviewRoom';
import InterviewReportPage from './features/candidate/interviews/pages/InterviewReportPage';

import RecruiterDashboard from './features/recruiter/pages/RecruiterDashboard';
import CandidateList from './features/recruiter/pages/CandidateList';
import TemplateManager from './features/recruiter/pages/TemplateManager';

import AdminDashboard from './features/admin/pages/AdminDashboard';
import UserManagement from './features/admin/pages/UserManagement';
import SystemSettings from './features/admin/pages/SystemSettings';

import { useAuthStore } from './store/authStore';

function RootRedirect() {
  const { isAuthenticated, user, token } = useAuthStore();
  if (!isAuthenticated || !user || !token) return <LandingPage />;
  if (user.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (user.role === 'recruiter') return <Navigate to="/recruiter/dashboard" replace />;
  return <Navigate to="/candidate/dashboard" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/home" element={<LandingPage />} />
        <Route path="/login" element={<Navigate to="/login/candidate" replace />} />
        <Route path="/login/candidate" element={<RoleLoginPage role="candidate" />} />
        <Route path="/login/recruiter" element={<RoleLoginPage role="recruiter" />} />
        <Route path="/admin/login" element={<RoleLoginPage role="admin" />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/" element={<RootRedirect />} />

        <Route
          path="/candidate/dashboard"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><CandidateDashboard /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/resume"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><ResumeManager /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/interviews"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><InterviewList /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/history"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><InterviewHistoryPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/analytics"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><CandidateAnalyticsPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/reminders"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><RemindersPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/profile"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><ProfileSettingsPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/interviews/:sessionId/check"
          element={
            <ProtectedRoute allowedRoles={['candidate']}>
              <Layout><PreFlightCheck /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/interviews/:sessionId/report"
          element={
            <ProtectedRoute allowedRoles={['candidate', 'recruiter', 'admin']}>
              <Layout><InterviewReportPage /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/interviews/:sessionId"
          element={
            <ProtectedRoute allowedRoles={['candidate', 'recruiter', 'admin']}>
              <Layout><InterviewRoom /></Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/recruiter/dashboard"
          element={
            <ProtectedRoute allowedRoles={['recruiter']}>
              <Layout><RecruiterDashboard /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/recruiter/candidates"
          element={
            <ProtectedRoute allowedRoles={['recruiter']}>
              <Layout><CandidateList /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/recruiter/templates"
          element={
            <ProtectedRoute allowedRoles={['recruiter']}>
              <Layout><TemplateManager /></Layout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Layout><AdminDashboard /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Layout><UserManagement /></Layout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Layout><SystemSettings /></Layout>
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
