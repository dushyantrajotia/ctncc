import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { ROLES } from './constants/roles.js';
import InstallAppPrompt from './components/InstallAppPrompt.jsx';
import NccLoader from './components/NccLoader.jsx';

const CadetDashboard = lazy(() => import('./pages/cadet/CadetDashboard.jsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'));
const CoordinatorDashboard = lazy(() => import('./pages/coordinator/CoordinatorDashboard.jsx'));

function RouteLoader() {
  return <NccLoader fullScreen showRipples size="lg" label="Loading portal" />;
}

export default function App() {
  const { role, initializing } = useAuth();

  if (initializing) {
    return <NccLoader fullScreen showRipples size="lg" label="Loading session" />;
  }

  return (
    <ToastProvider>
      <div className="app-shell">
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/cadet/dashboard"
              element={role === ROLES.CADET ? <CadetDashboard /> : <Navigate to="/login" />}
            />

            <Route
              path="/coordinator/*"
              element={role === ROLES.COORDINATOR ? <CoordinatorDashboard /> : <Navigate to="/login" />}
            />

            <Route
              path="/admin/*"
              element={role === ROLES.ADMIN ? <AdminLayout /> : <Navigate to="/login" />}
            />

            <Route path="*" element={<Navigate to="/login" />} />
          </Routes>
        </Suspense>
        <InstallAppPrompt />
      </div>
    </ToastProvider>
  );
}
