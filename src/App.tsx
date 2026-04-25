// src/App.jsx
import React, { useEffect } from 'react';
import { HashRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import 'leaflet-draw/dist/leaflet.draw.css';

import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import MapAnalysisPage from './pages/MapAnalysisPage';
import MarketplacePage from './pages/MarketplacePage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AdminDashboard from './pages/AdminDashboard';
import FollowupPage from './pages/FollowupPage';
import PartnersPage from './pages/PartnersPage';
import ApplyInstallerPage from './pages/ApplyInstallerPage';
import ProfilePage from './pages/ProfilePage';

import { useSolarStore } from './store/useSolarStore';
import { UserRole } from './types';

/**
 * Protected
 * ---------
 * Protege rutas por rol (admin/installer). Si no cumple, redirige a /login.
 */
const Protected = ({ allow, children }) => {
  const user = useSolarStore((s) => s.user);
  const isLoggedIn = useSolarStore((s) => s.isLoggedIn);
  const authReady = useSolarStore((s) => s.authReady);

  // Al recargar, Supabase tarda un momento en devolver la sesión.
  // Mientras tanto NO redirigimos para evitar "me manda al login aunque ya estaba logueado".
  if (!authReady) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-6">
        <div className="text-slate-200 font-bold">Cargando sesión...</div>
      </div>
    );
  }

  if (!isLoggedIn || !user) return <Navigate to="/login" replace />;
  if (!allow.includes(user.role)) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

/**
 * PageTransition
 * --------------
 * Animación suave entre rutas.
 */
const PageTransition = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    transition={{ duration: 0.3 }}
    className="h-full"
  >
    {children}
  </motion.div>
);

const AppContent = () => {
  const location = useLocation();

  const loadInstallersFromDb = useSolarStore((s) => s.loadInstallersFromDb);
  const loadProductsFromDb = useSolarStore((s) => s.loadProductsFromDb);
  const syncAuthFromSupabase = useSolarStore((s) => s.syncAuthFromSupabase);

  // ✅ SAFE: si no existe en tu store actual, será undefined y NO lo llamamos.
  const initAuthListener = useSolarStore((s) => s.initAuthListener);

  useEffect(() => {
    // 1) Listener (solo si existe)
    if (typeof initAuthListener === 'function') {
      initAuthListener();
    }

    // 2) Sync de sesión
    syncAuthFromSupabase?.().catch(() => undefined);

    // 3) Catálogos públicos
    loadInstallersFromDb?.().catch(() => undefined);
    loadProductsFromDb?.().catch(() => undefined);
  }, [initAuthListener, loadInstallersFromDb, loadProductsFromDb, syncAuthFromSupabase]);

  return (
    <div className="min-h-screen w-full bg-slate-950">
      <Navbar />

      <main className="min-h-[calc(100vh-64px)] pt-16 w-full overflow-y-auto">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
            <Route path="/analizar" element={<MapAnalysisPage />} />
            <Route path="/marketplace" element={<PageTransition><MarketplacePage /></PageTransition>} />
            <Route path="/login" element={<PageTransition><LoginPage /></PageTransition>} />

            <Route
              path="/dashboard"
              element={
                <Protected allow={[UserRole.INSTALLER]}>
                  <PageTransition><DashboardPage /></PageTransition>
                </Protected>
              }
            />

            <Route
              path="/admin"
              element={
                <Protected allow={[UserRole.ADMIN]}>
                  <PageTransition><AdminDashboard /></PageTransition>
                </Protected>
              }
            />

            <Route path="/seguimiento/:token" element={<PageTransition><FollowupPage /></PageTransition>} />
            <Route path="/partners" element={<PageTransition><PartnersPage /></PageTransition>} />
            <Route path="/apply-installer" element={<PageTransition><ApplyInstallerPage /></PageTransition>} />

            <Route
              path="/perfil"
              element={
                <Protected allow={[UserRole.CUSTOMER, UserRole.INSTALLER, UserRole.ADMIN]}>
                  <PageTransition><ProfilePage /></PageTransition>
                </Protected>
              }
            />

            {/* ruta no encontrada */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </main>
    </div>
  );
};

const App = () => (
  <HashRouter>
    <AppContent />
  </HashRouter>
);

export default App;
