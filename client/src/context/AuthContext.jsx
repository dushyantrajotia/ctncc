import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [role, setRole] = useState(null); // 'admin' | 'cadet' | null
  const [cadetData, setCadetData] = useState(null); // cadet profile + events + qr
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const loginCadet = (cadet, qrUrl) => {
    setRole('cadet');
    setCadetData(cadet);
    setQrDataUrl(qrUrl);
  };

  const loginAdmin = () => {
    setRole('admin');
    setCadetData(null);
    setQrDataUrl(null);
  };

  const logout = () => {
    setRole(null);
    setCadetData(null);
    setQrDataUrl(null);
  };

  return (
    <AuthContext.Provider value={{ role, cadetData, qrDataUrl, loginCadet, loginAdmin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
