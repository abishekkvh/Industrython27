import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  ProfileCompletedRoute,
  ProtectedAdminRoute,
  ProtectedStudentRoute,
} from './components/auth/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { isSupabaseConfigured } from './lib/supabase';
import { recordSiteView } from './services/api';
const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })));
const CompleteProfilePage = lazy(() => import('./pages/CompleteProfilePage').then((module) => ({ default: module.CompleteProfilePage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })));
const LoginPage = lazy(() => import('./pages/LoginPage').then((module) => ({ default: module.LoginPage })));
const RegistrationSuccessPage = lazy(() => import('./pages/RegistrationSuccessPage').then((module) => ({ default: module.RegistrationSuccessPage })));
const TeamPage = lazy(() => import('./pages/TeamPage').then((module) => ({ default: module.TeamPage })));

const VIEW_SESSION_KEY = 'mepco_techsprint_view_recorded';
let viewRecordedInMemory = false;

export function App() {
  useEffect(() => {
    if (!isSupabaseConfigured || viewRecordedInMemory) return;
    try {
      if (window.sessionStorage.getItem(VIEW_SESSION_KEY) === '1') {
        viewRecordedInMemory = true;
        return;
      }
      window.sessionStorage.setItem(VIEW_SESSION_KEY, '1');
    } catch {
      // Ignore storage access restrictions
    }
    viewRecordedInMemory = true;
    void recordSiteView().catch(() => {});
  }, []);

  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<div className="portal-page"><main className="portal-main" role="status">Loading your workspace…</main></div>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedStudentRoute />}>
              <Route path="/complete-profile" element={<CompleteProfilePage />} />

              <Route element={<ProfileCompletedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/register" element={<Navigate to="/team" replace />} />
                <Route path="/registration-success" element={<RegistrationSuccessPage />} />
              </Route>
            </Route>

            <Route element={<ProtectedAdminRoute />}>
              <Route path="/admin" element={<AdminPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
