import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage.jsx';
import CadetDashboard from './pages/cadet/CadetDashboard.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import { useAuth } from './context/AuthContext.jsx';

export default function App() {
  const { role } = useAuth();

  return (
    <div className="app-shell">
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/cadet/dashboard"
          element={role === 'cadet' ? <CadetDashboard /> : <Navigate to="/login" />}
        />
        <Route
          path="/admin/*"
          element={role === 'admin' ? <AdminLayout /> : <Navigate to="/login" />}
        />
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
    </div>
  );
}
