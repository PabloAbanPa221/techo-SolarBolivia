import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Sun, User, LogOut, LayoutDashboard, ShieldCheck, ShoppingCart, UserCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSolarStore } from '../store/useSolarStore';
import { UserRole } from '../types';
import CartDrawer from './Cart/CartDrawer';

const Navbar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const { isLoggedIn, user, logout, cart } = useSolarStore();

  const [isCartOpen, setIsCartOpen] = useState(false);

  const isActive = (path: string) => location.pathname === path;

  const cartItemsCount = useMemo(
    () => (cart ?? []).reduce((acc, item) => acc + (item.quantity ?? 0), 0),
    [cart]
  );

  const roleLabel = useMemo(() => {
    if (!isLoggedIn) return { top: 'INVITADO', bottom: 'Guest' };

    if (user?.role === UserRole.ADMIN) return { top: 'ADMIN', bottom: 'Master' };
    if (user?.role === UserRole.INSTALLER) return { top: 'INSTALADOR', bottom: 'Socio' };

    return { top: 'CLIENTE', bottom: 'Cliente' };
  }, [isLoggedIn, user?.role]);

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 h-16 z-[3000] bg-white/80 dark:bg-slate-950/80 backdrop-blur-md px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-8 h-8 bg-amber-500 rounded-lg flex items-center justify-center shadow-lg shadow-amber-500/20 group-hover:scale-110 transition-transform">
            <Sun className="text-white w-5 h-5 fill-current" />
          </div>
          <span className="font-black text-xl tracking-tighter">
            TechoSolar<span className="text-amber-500">BO</span>
          </span>
        </Link>

        <div className="hidden md:flex items-center gap-1">
          <NavTab to="/analizar" active={isActive('/analizar')}>
            Analizador
          </NavTab>
          <NavTab to="/marketplace" active={isActive('/marketplace')}>
            Marketplace
          </NavTab>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsCartOpen(true)}
            className="relative p-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-amber-500 hover:text-white transition-all group"
            aria-label="Abrir carrito"
          >
            <ShoppingCart className="w-5 h-5" />

            <AnimatePresence>
              {cartItemsCount > 0 && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  className="absolute -top-1 -right-1 w-5 h-5 bg-amber-500 text-slate-900 text-[10px] font-black rounded-full border-2 border-white dark:border-slate-950 flex items-center justify-center"
                >
                  {cartItemsCount}
                </motion.div>
              )}
            </AnimatePresence>
          </button>

          <AnimatePresence mode="wait">
            {isLoggedIn ? (
              <motion.div
                key="logged"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3"
              >
                {user?.role === UserRole.ADMIN && (
                  <Link
                    to="/admin"
                    className="hidden md:flex items-center gap-2 p-2 px-4 bg-purple-500/10 text-purple-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-600 hover:text-white transition-all"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Panel Maestro
                  </Link>
                )}

                {user?.role === UserRole.INSTALLER && (
                  <Link
                    to="/dashboard"
                    className="hidden md:flex items-center gap-2 p-2 px-4 bg-slate-100 dark:bg-slate-800 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-500 hover:text-white transition-all"
                  >
                    <LayoutDashboard className="w-4 h-4" /> Mi Negocio
                  </Link>
                )}

                {user?.role === UserRole.CUSTOMER && (
                  <Link
                    to="/apply-installer"
                    className="hidden md:flex items-center gap-2 p-2 px-4 bg-amber-500/10 text-amber-600 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-500 hover:text-slate-900 transition-all"
                  >
                    Postular
                  </Link>
                )}

                <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-full">
                  <Link
                    to="/perfil"
                    className="flex items-center gap-2 px-2 hover:opacity-75 transition-opacity"
                    title="Mi perfil"
                  >
                    <div className="w-8 h-8 bg-amber-500 rounded-full flex items-center justify-center font-black text-xs text-slate-900 shrink-0">
                      {user?.name?.[0]?.toUpperCase() ?? 'U'}
                    </div>

                    <div className="hidden sm:block">
                      <div className="text-[10px] font-black leading-none text-slate-900 dark:text-white uppercase truncate max-w-[90px]">
                        {user?.name ?? 'Usuario'}
                      </div>
                      <div className="text-[8px] font-bold text-slate-400 uppercase tracking-tighter">
                        {roleLabel.top} • {roleLabel.bottom}
                      </div>
                    </div>
                  </Link>

                  <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" />

                  <Link
                    to="/perfil"
                    className="p-1.5 text-slate-400 hover:text-amber-500 transition-colors"
                    title="Mi perfil"
                    aria-label="Mi perfil"
                  >
                    <UserCircle className="w-4 h-4" />
                  </Link>

                  <button
                    onClick={() => logout()}
                    className="p-1.5 mr-1 text-slate-400 hover:text-red-500 transition-colors"
                    title="Cerrar sesión"
                    aria-label="Cerrar sesión"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="guest"
                initial={{ opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3"
              >
                <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    INVITADO
                  </span>
                </div>

                <button
                  onClick={() => navigate('/login')}
                  className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  aria-label="Ir a login"
                >
                  <User className="w-5 h-5" />
                </button>

                <Link
                  to="/analizar"
                  className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-5 py-2 rounded-full text-sm font-bold transition-all hover:scale-105 active:scale-95 shadow-lg"
                >
                  Empezar
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </nav>

      <AnimatePresence>
        {isCartOpen && <CartDrawer onClose={() => setIsCartOpen(false)} />}
      </AnimatePresence>
    </>
  );
};

const NavTab: React.FC<{ to: string; active: boolean; children: React.ReactNode }> = ({
  to,
  active,
  children
}) => (
  <Link
    to={to}
    className={`px-5 py-2 rounded-full text-sm font-bold transition-all relative ${
      active ? 'text-amber-500' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
    }`}
  >
    {children}
    {active && (
      <motion.div layoutId="nav-pill" className="absolute inset-0 bg-amber-500/10 rounded-full -z-10" />
    )}
  </Link>
);

export default Navbar;
