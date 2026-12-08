import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  ProfileCompletedRoute,
  ProtectedAdminRoute,
  ProtectedStudentRoute,
} from './components/auth/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import { AdminPage } from './pages/AdminPage';
import { CompleteProfilePage } from './pages/CompleteProfilePage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { RegistrationSuccessPage } from './pages/RegistrationSuccessPage';
import { TeamPage } from './pages/TeamPage';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedStudentRoute />}>
            <Route path="/complete-profile" element={<CompleteProfilePage />} />

            <Route element={<ProfileCompletedRoute />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/registration-success" element={<RegistrationSuccessPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedAdminRoute />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
