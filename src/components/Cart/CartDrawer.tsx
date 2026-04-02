
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, ShoppingBag, Trash2, ArrowRight, Zap, 
  ShoppingCart, Plus, Minus, MapPin, 
  Locate, Send, CheckCircle2, Loader2, Info, ArrowLeft, Sun,
  Shield, Package, User, Phone, List
} from 'lucide-react';
import { useSolarStore } from '../../store/useSolarStore';
import { CartItem } from '../../types';

interface CartDrawerProps {
  onClose: () => void;
}

const CartDrawer: React.FC<CartDrawerProps> = ({ onClose }) => {
  const { cart, removeFromCart, updateCartQuantity, getCartTotal, clearCart, processOrder, user, installers } = useSolarStore();
  const [step, setStep] = useState<'list' | 'checkout' | 'success'>('list');
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deliveryData, setDeliveryData] = useState({
    name: user?.name || '',
    phone: '',
    location: ''
  });

  const handleLocate = () => {
    setIsLocating(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition((position) => {
        setDeliveryData(prev => ({ 
          ...prev, 
          location: `GPS: ${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}` 
        }));
        setIsLocating(false);
      }, (error) => {
        console.error(error);
        setIsLocating(false);
      });
    } else {
      setIsLocating(false);
    }
  };

  const handleSubmitOrder = () => {
    setIsSubmitting(true);
    setTimeout(() => {
      processOrder(deliveryData);
      setIsSubmitting(false);
      setStep('success');
    }, 2000);
  };

  const groupedByInstaller = cart.reduce((acc, item) => {
    if (!acc[item.installerId]) acc[item.installerId] = [];
    acc[item.installerId].push(item);
    return acc;
  }, {} as Record<string, CartItem[]>);

  const uniqueInstallersCount = Object.keys(groupedByInstaller).length;

  return (
    <div className="fixed inset-0 z-[2100] flex justify-end">
      {/* Overlay with blur and darkening */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
      />

      {/* The Drawer with premium width and maximized product area */}
      <motion.div 
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 32, stiffness: 200 }}
        className="relative w-full max-w-4xl h-full bg-white dark:bg-slate-900 shadow-[0_0_120px_rgba(0,0,0,0.6)] flex flex-col md:flex-row overflow-hidden border-l border-white/5"
      >
        <div className="flex-1 flex flex-col h-full overflow-hidden">
          {/* Header */}
          <div className="p-8 md:p-10 border-b border-slate-100 dark:border-white/5 flex items-center justify-between bg-white dark:bg-slate-900 sticky top-0 z-10 shrink-0">
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 bg-amber-500 rounded-3xl flex items-center justify-center text-slate-900 shadow-2xl shadow-amber-500/30">
                <ShoppingCart className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-3xl md:text-4xl font-black tracking-tighter text-slate-900 dark:text-white leading-none mb-1">
                  {step === 'list' ? 'Tu Selección Solar' : step === 'checkout' ? 'Casi listo' : 'Solicitud Enviada'}
                </h2>
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                  <Package className="w-3 h-3" /> {cart.length} productos · {uniqueInstallersCount} empresas socias
                </p>
              </div>
            </div>
            <button onClick={onClose} className="p-4 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition-all group">
              <X className="w-8 h-8 text-slate-400 group-hover:rotate-90 transition-transform" />
            </button>
          </div>

          {/* Dynamic Step Content - Scrollable Area maximized */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-8 md:p-12">
            <AnimatePresence mode="wait">
              {step === 'list' && (
                <motion.div key="list" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }} className="space-y-12">
                  {cart.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-10 py-32">
                      <div className="w-40 h-40 bg-slate-50 dark:bg-slate-800/50 rounded-[4rem] flex items-center justify-center text-slate-300 relative">
                        <ShoppingBag className="w-20 h-20" />
                      </div>
                      <h3 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">Carrito vacío</h3>
                      <button onClick={onClose} className="bg-amber-500 text-slate-900 px-14 py-5 rounded-2xl font-black text-sm uppercase tracking-widest shadow-2xl shadow-amber-500/30">Volver a ver productos</button>
                    </div>
                  ) : (
                    <div className="space-y-12 pb-10">
                      {(Object.entries(groupedByInstaller) as [string, CartItem[]][]).map(([installerId, items]) => {
                        const installerName = installers.find(i => i.id === installerId)?.name || `Empresa ID: ${installerId}`;
                        return (
                          <div key={installerId} className="space-y-6">
                            <div className="flex items-center gap-4">
                              <div className="px-5 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-full text-[10px] font-black uppercase tracking-widest">Proveedor: {installerName}</div>
                              <div className="h-[1px] flex-1 bg-slate-100 dark:bg-slate-800" />
                            </div>
                            <div className="grid grid-cols-1 gap-4">
                              {items.map(item => (
                                <div key={item.id} className="bg-white dark:bg-slate-800/30 p-8 rounded-[3rem] border border-slate-100 dark:border-white/5 flex items-center gap-8 group hover:shadow-2xl transition-all">
                                  <div className="w-24 h-24 bg-slate-50 dark:bg-slate-950 rounded-3xl p-4 flex-shrink-0">
                                    <img src={item.image} alt={item.name} className="w-full h-full object-contain" />
                                  </div>
                                  <div className="flex-1">
                                    <span className="text-[9px] font-black text-amber-500 uppercase tracking-widest">{item.brand}</span>
                                    <h4 className="font-black text-xl text-slate-900 dark:text-white mb-1">{item.name}</h4>
                                    <div className="text-lg font-bold text-slate-400">Bs {item.price.toLocaleString()}</div>
                                  </div>
                                  <div className="flex flex-col items-end gap-3">
                                    <div className="flex items-center bg-slate-100 dark:bg-slate-900 rounded-2xl p-2 shadow-inner">
                                      <button onClick={() => updateCartQuantity(item.id, -1)} className="w-10 h-10 flex items-center justify-center hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-colors"><Minus className="w-4 h-4" /></button>
                                      <span className="w-12 text-center text-lg font-black">{item.quantity}</span>
                                      <button onClick={() => updateCartQuantity(item.id, 1)} className="w-10 h-10 flex items-center justify-center hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-colors"><Plus className="w-4 h-4" /></button>
                                    </div>
                                    <button onClick={() => removeFromCart(item.id)} className="text-slate-300 hover:text-red-500 transition-colors p-2"><Trash2 className="w-5 h-5" /></button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}

              {step === 'checkout' && (
                <motion.div key="checkout" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }} className="space-y-12">
                  <div className="bg-amber-50 dark:bg-amber-900/10 p-10 rounded-[3.5rem] border border-amber-500/20 flex gap-6">
                    <Info className="w-10 h-10 text-amber-500 shrink-0" />
                    <div>
                      <h4 className="font-black text-amber-500 uppercase tracking-widest text-xs mb-2">Pago directo al socio</h4>
                      <p className="text-lg text-amber-900/70 dark:text-amber-100/70 font-medium">Cada empresa contactada coordinará contigo el método de pago (QR, Transferencia) y la logística de entrega de forma privada.</p>
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-8">
                    <Input icon={<User className="w-5 h-5" />} label="Nombre completo" value={deliveryData.name} onChange={v => setDeliveryData({...deliveryData, name: v})} placeholder="Tu nombre" />
                    <Input icon={<Phone className="w-5 h-5" />} label="WhatsApp" value={deliveryData.phone} onChange={v => setDeliveryData({...deliveryData, phone: v})} placeholder="+591 7XXXXXXX" />
                  </div>
                  <div className="space-y-3">
                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 ml-4">Dirección o Referencia</label>
                    <div className="relative group">
                      <div className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-amber-500 transition-colors"><MapPin className="w-6 h-6" /></div>
                      <input type="text" value={deliveryData.location} onChange={e => setDeliveryData({...deliveryData, location: e.target.value})} placeholder="Ej: Av. Bush entre 2do y 3ro" className="w-full p-8 pl-16 bg-slate-50 dark:bg-slate-950 rounded-[2.5rem] font-bold text-lg outline-none pr-40 border-2 border-transparent focus:border-amber-500/30 transition-all" />
                      <button onClick={handleLocate} disabled={isLocating} className="absolute right-4 top-1/2 -translate-y-1/2 bg-white dark:bg-slate-800 p-4 rounded-2xl flex items-center gap-3 text-xs font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all">
                        {isLocating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Locate className="w-4 h-4 text-amber-500" />} GPS
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 'success' && (
                <motion.div key="success" initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} className="h-full flex flex-col items-center justify-center text-center p-16 space-y-12">
                  <CheckCircle2 className="w-32 h-32 text-emerald-500" />
                  <h3 className="text-6xl font-black tracking-tighter">¡Solicitud Enviada!</h3>
                  <p className="text-slate-500 text-xl font-medium max-w-md mx-auto">Pronto serás contactado por los instaladores para coordinar la entrega.</p>
                  <button onClick={onClose} className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-20 py-6 rounded-3xl font-black text-xl hover:scale-105 active:scale-95 transition-all">Cerrar</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Footer Navigation */}
          {cart.length > 0 && step !== 'success' && (
            <div className="p-8 md:p-12 border-t border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-slate-950/40 backdrop-blur-xl shrink-0">
              <div className="flex items-center justify-between mb-10">
                <div className="space-y-1">
                  <span className="text-[11px] font-black text-amber-500 uppercase tracking-[0.4em] block">Presupuesto Estimado</span>
                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-black text-slate-300">Bs</span>
                    <span className="text-6xl font-black text-slate-900 dark:text-white tracking-tighter">{getCartTotal().toLocaleString()}</span>
                  </div>
                </div>
                {step === 'checkout' && (
                   <button onClick={() => setStep('list')} className="p-6 rounded-[2rem] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl hover:scale-110 active:scale-90 transition-all">
                     <ArrowLeft className="w-8 h-8" />
                   </button>
                )}
              </div>
              <motion.button 
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={step === 'list' ? () => setStep('checkout') : handleSubmitOrder}
                disabled={isSubmitting || (step === 'checkout' && (!deliveryData.phone || !deliveryData.location))}
                className="w-full py-8 rounded-[2.5rem] font-black text-2xl flex items-center justify-center gap-5 shadow-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:shadow-amber-500/10 transition-all disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-8 h-8 animate-spin" /> : step === 'list' ? <>Siguiente paso <ArrowRight className="w-8 h-8" /></> : <>Enviar a {uniqueInstallersCount} Socios <Send className="w-7 h-7" /></>}
              </motion.button>
              {step === 'list' && (
                <button onClick={clearCart} className="w-full text-center text-[10px] font-black uppercase tracking-[0.5em] text-slate-400 hover:text-red-500 transition-colors mt-8">Vaciar mi selección solar</button>
              )}
            </div>
          )}
        </div>

        {/* Info Sidebar Desktop */}
        <div className="hidden lg:flex w-80 bg-slate-50 dark:bg-slate-950/50 border-l border-white/5 p-12 flex-col gap-12 overflow-y-auto shrink-0">
          <div className="space-y-6">
             <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-3xl flex items-center justify-center shadow-2xl">
                <Shield className="w-8 h-8 text-emerald-500" />
             </div>
             <h5 className="font-black text-lg tracking-tight leading-tight">Socios Verificados</h5>
             <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Empresas con garantía legal en Bolivia.</p>
          </div>
          <div className="space-y-6">
             <div className="w-16 h-16 bg-white dark:bg-slate-800 rounded-3xl flex items-center justify-center shadow-2xl">
                <Sun className="w-8 h-8 text-amber-500" />
             </div>
             <h5 className="font-black text-lg tracking-tight leading-tight">Logística Directa</h5>
             <p className="text-[11px] text-slate-500 font-bold uppercase tracking-widest">Entrega y armado en tu ciudad coordinado por cada proveedor.</p>
          </div>
          <div className="mt-auto pt-10 border-t border-white/10 opacity-30">
             <div className="flex items-center gap-4">
               <Zap className="w-6 h-6" />
               <span className="text-[10px] font-black uppercase tracking-[0.5em]">TechoSolar BO</span>
             </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

const Input = ({ label, value, onChange, placeholder, icon, type = "text" }: { label: string, value: string, onChange: (v: string) => void, placeholder?: string, icon: any, type?: string }) => (
  <div className="space-y-3">
    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 ml-4">{label}</label>
    <div className="relative group">
      <div className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-amber-500 transition-colors">
        {icon}
      </div>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="w-full p-6 pl-16 bg-slate-50 dark:bg-slate-950 rounded-[2rem] font-bold text-lg outline-none border-2 border-transparent focus:border-amber-500/30 transition-all" />
    </div>
  </div>
);

export default CartDrawer;
