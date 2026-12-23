import React, { createContext, useContext, useEffect, useState } from 'react';
import { fetchSession } from '../api/api.js';
import { ROLES } from '../constants/roles.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [role, setRole] = useState(null);
  const [cadetData, setCadetData] = useState(null);
  const [coordinatorData, setCoordinatorData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const hydrateSession = async () => {
      try {
        const session = await fetchSession();
        if (session?.authenticated && session?.role) {
          setRole(session.role);
          if (session.role === ROLES.CADET) {
            if (session.cadet) {
              setCadetData(session.cadet);
              setQrDataUrl(session.qrDataUrl || null);
              try {
                sessionStorage.setItem('ctncc_cadet', JSON.stringify(session.cadet));
                if (session.qrDataUrl) sessionStorage.setItem('ctncc_qr', session.qrDataUrl);
              } catch (e) {}
            } else {
              try {
                const cached = sessionStorage.getItem('ctncc_cadet');
                if (cached) {
                  setCadetData(JSON.parse(cached));
                  setQrDataUrl(sessionStorage.getItem('ctncc_qr') || null);
                }
              } catch (e) {}
            }
          } else if (session.role === ROLES.COORDINATOR) {
            if (session.coordinator) {
              setCoordinatorData(session.coordinator);
              try {
                sessionStorage.setItem('ctncc_coordinator', JSON.stringify(session.coordinator));
              } catch (e) {}
            } else {
              try {
                const cached = sessionStorage.getItem('ctncc_coordinator');
                if (cached) setCoordinatorData(JSON.parse(cached));
              } catch (e) {}
            }
          }
        } else {
          setRole(null);
          setCadetData(null);
          setCoordinatorData(null);
          setQrDataUrl(null);
          try {
            sessionStorage.removeItem('ctncc_cadet');
            sessionStorage.removeItem('ctncc_qr');
            sessionStorage.removeItem('ctncc_coordinator');
          } catch (e) {}
        }
      } catch (err) {
        setRole(null);
      } finally {
        setInitializing(false);
      }
    };

    hydrateSession();
  }, []);

  const loginCadet = (cadet, qrUrl) => {
    setRole(ROLES.CADET);
    setCadetData(cadet);
    setCoordinatorData(null);
    setQrDataUrl(qrUrl);
    try {
      sessionStorage.setItem('ctncc_cadet', JSON.stringify(cadet));
      if (qrUrl) sessionStorage.setItem('ctncc_qr', qrUrl);
      sessionStorage.removeItem('ctncc_coordinator');
    } catch (e) {}
  };

  const loginCoordinator = (coordinator) => {
    setRole(ROLES.COORDINATOR);
    setCoordinatorData(coordinator);
    setCadetData(null);
    setQrDataUrl(null);
    try {
      sessionStorage.setItem('ctncc_coordinator', JSON.stringify(coordinator));
      sessionStorage.removeItem('ctncc_cadet');
      sessionStorage.removeItem('ctncc_qr');
    } catch (e) {}
  };

  const loginAdmin = () => {
    setRole(ROLES.ADMIN);
    setCadetData(null);
    setCoordinatorData(null);
    setQrDataUrl(null);
    try {
      sessionStorage.removeItem('ctncc_cadet');
      sessionStorage.removeItem('ctncc_qr');
      sessionStorage.removeItem('ctncc_coordinator');
    } catch (e) {}
  };

  const logout = () => {
    setRole(null);
    setCadetData(null);
    setCoordinatorData(null);
    setQrDataUrl(null);
    try {
      sessionStorage.removeItem('ctncc_cadet');
      sessionStorage.removeItem('ctncc_qr');
      sessionStorage.removeItem('ctncc_coordinator');
    } catch (e) {}
  };

  return (
    <AuthContext.Provider value={{ 
      role, 
      initializing,
      cadetData, 
      coordinatorData,
      qrDataUrl, 
      loginCadet, 
      loginCoordinator,
      loginAdmin,
      logout 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
