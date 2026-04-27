
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, ShieldCheck, Star, MapPin, Phone, Mail, 
  Send, FileUp, CheckCircle2, Loader2, Award, 
  Info, Globe, InfoIcon, Shield, ChevronRight,
  FileText, Upload, Paperclip, FileType,
  Zap, ArrowRight, ArrowLeft, Lock, UserPlus
} from 'lucide-react';
import { Installer, UserRole } from '../../types';
import { useSolarStore } from '../../store/useSolarStore';

interface InstallerDetailModalProps {
  installer: Installer;
  onClose: () => void;
}

export const InstallerDetailModal: React.FC<InstallerDetailModalProps> = ({ installer, onClose }) => {
  const { results, selectedRoof, addLead, isLoggedIn, user, login } = useSolarStore();
  const [step, setStep] = useState<'info' | 'auth' | 'form' | 'success'>('info');
  const [formData, setFormData] = useState({ 
    name: user?.name || '', 
    phone: '' 
  });
  const [authForm, setAuthForm] = useState({ email: '', password: '', isRegister: false });
  const [isSending, setIsSending] = useState(false);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isUsingCurrentAnalysis, setIsUsingCurrentAnalysis] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleApplyClick = () => {
    if (isLoggedIn) {
      setStep('form');
    } else {
      setStep('auth');
    }
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSending(true);
    // Simulación de login/registro
    setTimeout(() => {
      login(authForm.email, UserRole.CUSTOMER);
      setIsSending(false);
      setStep('form');
    }, 1500);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setAttachedFile(e.target.files[0]);
      setIsUsingCurrentAnalysis(false);
    }
  };

  const useCurrentReport = () => {
    setIsUsingCurrentAnalysis(true);
    setAttachedFile(null);
  };

  const handleSubmitLead = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSending(true);
    setTimeout(() => {
      addLead({
        installerId: installer.id,
        customerName: formData.name,
        customerPhone: formData.phone,
        analysisId: selectedRoof?.id || 'manual_upload',
        analysisSummary: isUsingCurrentAnalysis && results 
          ? `${selectedRoof?.area.toFixed(0)}m² - ${results.kwp} kWp` 
          : 'Análisis cargado por PDF',
        reportAttached: true
      });
      setIsSending(false);
      setStep('success');
    }, 2500);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[1100] flex items-center justify-center p-4 md:p-10 overflow-hidden"
    >
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-md" onClick={onClose} />
      
      <motion.div 
        initial={{ scale: 0.9, y: 20, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.9, y: 20, opacity: 0 }}
        className="relative w-full max-w-6xl h-full max-h-[92vh] bg-white dark:bg-slate-900 rounded-[2rem] md:rounded-[3.5rem] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col md:flex-row border border-slate-200 dark:border-white/5"
      >
        <button onClick={onClose} className="absolute top-8 right-8 z-50 p-2.5 bg-white dark:bg-slate-800 rounded-full hover:bg-amber-500 hover:text-white transition-all shadow-xl border border-slate-100 dark:border-slate-700">
          <X className="w-5 h-5" />
        </button>

        {/* Panel Izquierdo: Branding y Perfil */}
        <div className="md:w-[38%] relative bg-slate-100 dark:bg-slate-950 flex-shrink-0">
          <img src={installer.image} alt={installer.name} className="w-full h-full object-cover opacity-60 dark:opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent" />
          <div className="absolute bottom-12 left-12 right-12 text-white">
            <div className="flex items-center gap-2 mb-6">
              {installer.verified && (
                <div className="bg-amber-500 text-slate-950 text-[10px] font-black px-4 py-1.5 rounded-full flex items-center gap-2 shadow-lg">
                  <ShieldCheck className="w-3.5 h-3.5" /> SOCIO VERIFICADO
                </div>
              )}
            </div>
            <h2 className="text-5xl font-black tracking-tighter mb-6 leading-[0.9]">{installer.name}</h2>
            <div className="flex flex-col gap-4 text-sm font-bold text-slate-300">
              <div className="flex items-center gap-3"><Star className="w-5 h-5 text-amber-500 fill-current" /> <span className="text-white">{installer.rating}</span> ({installer.reviewsCount} reseñas)</div>
              <div className="flex items-center gap-3"><MapPin className="w-5 h-5 text-amber-500" /> {installer.location}</div>
            </div>
          </div>
        </div>

        {/* Panel Derecho: Contenido Dinámico */}
        <div className="flex-1 overflow-y-auto no-scrollbar bg-white dark:bg-slate-900">
          <AnimatePresence mode="wait">
            {step === 'info' && (
              <motion.div key="step-info" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="p-16 space-y-12">
                <section>
                  <span className="text-[10px] font-black uppercase tracking-[0.4em] text-amber-500 mb-4 block">Especialidad Fotovoltaica</span>
                  <h3 className="text-4xl font-black tracking-tighter mb-6">Excelencia en Ingeniería</h3>
                  <p className="text-slate-500 dark:text-slate-400 text-lg font-medium leading-relaxed">
                    {installer.description || "Líder regional con certificación ENDE/CRE. Especializados en maximizar el retorno de inversión."}
                  </p>
                </section>

                <div className="grid grid-cols-2 gap-6">
                  <DetailCard icon={<Shield className="w-6 h-6" />} label="Garantía de Obra" value="25 Años" />
                  <DetailCard icon={<Zap className="w-6 h-6" />} label="Eficiencia" value="Tier 1" />
                </div>

                <button 
                  onClick={handleApplyClick}
                  className="w-full bg-slate-950 dark:bg-white text-white dark:text-slate-950 py-8 rounded-[2.5rem] font-black text-2xl shadow-2xl flex items-center justify-center gap-4 transition-all hover:scale-[1.02] active:scale-95 group"
                >
                  Solicitar Cotización <ArrowRight className="w-6 h-6 group-hover:translate-x-2 transition-transform" />
                </button>
              </motion.div>
            )}

            {step === 'auth' && (
              <motion.div key="step-auth" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }} className="p-16 h-full flex flex-col justify-center">
                <header className="mb-10">
                  <div className="w-16 h-16 bg-amber-500/10 rounded-3xl flex items-center justify-center mb-6">
                    <Lock className="w-8 h-8 text-amber-500" />
                  </div>
                  <h3 className="text-4xl font-black tracking-tighter mb-4">Crea tu cuenta primero</h3>
                  <p className="text-slate-500 text-lg font-medium leading-relaxed">
                    Para conectar con instaladores certificados y guardar tu análisis, necesitamos verificar tu identidad.
                  </p>
                </header>

                <form onSubmit={handleAuthSubmit} className="space-y-6">
                  <div className="space-y-4">
                    <Input label="Email" value={authForm.email} onChange={v => setAuthForm({...authForm, email: v})} placeholder="tu@email.com" type="email" />
                    <Input label="Contraseña" value={authForm.password} onChange={v => setAuthForm({...authForm, password: v})} placeholder="••••••••" type="password" />
                  </div>
                  
                  <button 
                    disabled={isSending}
                    className="w-full bg-amber-500 text-slate-900 py-6 rounded-[2rem] font-black text-xl flex items-center justify-center gap-3 hover:scale-[1.02] transition-all disabled:opacity-50"
                  >
                    {isSending ? <Loader2 className="w-6 h-6 animate-spin" /> : <UserPlus className="w-6 h-6" />}
                    {authForm.isRegister ? 'Crear Cuenta' : 'Continuar con Email'}
                  </button>

                  <p className="text-center text-sm font-bold text-slate-400">
                    {authForm.isRegister ? '¿Ya tienes cuenta?' : '¿Nuevo en TechoSolar?'} 
                    <button 
                      type="button" 
                      onClick={() => setAuthForm({...authForm, isRegister: !authForm.isRegister})}
                      className="ml-2 text-amber-500 hover:underline"
                    >
                      {authForm.isRegister ? 'Inicia sesión' : 'Regístrate aquí'}
                    </button>
                  </p>
                </form>
              </motion.div>
            )}

            {step === 'form' && (
              <motion.div key="step-form" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="p-16 space-y-10">
                <header>
                  <h3 className="text-5xl font-black tracking-tighter mb-4">Formalizar Propuesta</h3>
                  <p className="text-slate-500 text-lg font-medium">Hola {user?.name}, completa los detalles para enviar tu solicitud.</p>
                </header>

                <form onSubmit={handleSubmitLead} className="space-y-8">
                  <div className="grid md:grid-cols-2 gap-6">
                    <Input label="Nombre de Contacto" value={formData.name} onChange={v => setFormData({...formData, name: v})} />
                    <Input label="WhatsApp" value={formData.phone} onChange={v => setFormData({...formData, phone: v})} placeholder="+591 7XXXXXXX" />
                  </div>

                  <div className="space-y-4">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-4">Informe del Análisis</label>
                    {results && (
                      <button 
                        type="button" onClick={useCurrentReport}
                        className={`w-full p-6 rounded-[2rem] border-2 transition-all flex items-center justify-between ${isUsingCurrentAnalysis ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/10' : 'border-slate-100 dark:border-slate-800'}`}
                      >
                        <div className="flex items-center gap-4 text-left">
                          <FileText className="w-6 h-6 text-amber-500" />
                          <div>
                            <div className="text-sm font-black uppercase">Usar análisis actual</div>
                            <div className="text-xs text-slate-400">{results.kwp} kWp · Ahorro Bs {results.savingsBs}/año</div>
                          </div>
                        </div>
                        {isUsingCurrentAnalysis && <CheckCircle2 className="w-6 h-6 text-amber-500" />}
                      </button>
                    )}
                  </div>

                  <button 
                    disabled={isSending}
                    className="w-full bg-slate-950 dark:bg-white text-white dark:text-slate-950 py-8 rounded-[2.5rem] font-black text-2xl shadow-2xl flex items-center justify-center gap-4 transition-all hover:scale-[1.02] disabled:opacity-50"
                  >
                    {isSending ? <Loader2 className="w-8 h-8 animate-spin" /> : <Send className="w-7 h-7" />}
                    Enviar Solicitud
                  </button>
                </form>
              </motion.div>
            )}

            {step === 'success' && (
              <motion.div key="step-success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="h-full flex flex-col items-center justify-center p-20 text-center">
                <div className="w-28 h-28 md:w-40 md:h-40 bg-emerald-500/10 rounded-[4rem] flex items-center justify-center mb-12 relative">
                  <CheckCircle2 className="w-20 h-20 text-emerald-500" />
                  <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0, 0.5] }} transition={{ repeat: Infinity, duration: 2 }} className="absolute inset-0 border-4 border-emerald-500 rounded-[4rem]" />
                </div>
                <h3 className="text-4xl md:text-6xl font-black tracking-tighter mb-6 leading-none">¡Recibido!</h3>
                <p className="text-slate-500 text-xl font-medium max-w-lg mb-16">
                  {installer.name} ha recibido tu análisis. Te contactarán pronto.
                </p>
                <button onClick={onClose} className="px-16 py-6 bg-slate-950 dark:bg-white text-white dark:text-slate-950 rounded-[2rem] font-black text-xl transition-all hover:scale-105">
                  Cerrar
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
};

const DetailCard = ({ icon, label, value }: { icon: any, label: string, value: string }) => (
  <div className="bg-slate-50 dark:bg-slate-800/40 p-6 rounded-[2rem] border border-slate-100 dark:border-white/5 flex flex-col gap-3 group hover:border-amber-500/30 transition-all">
    <div className="text-amber-500 bg-white dark:bg-slate-800 w-12 h-12 rounded-xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">{icon}</div>
    <div>
      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">{label}</div>
      <div className="text-lg font-black text-slate-900 dark:text-white">{value}</div>
    </div>
  </div>
);

const Input = ({ label, value, onChange, placeholder, type = "text" }: { label: string, value: string, onChange: (v: string) => void, placeholder?: string, type?: string }) => (
  <div className="space-y-1.5">
    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 ml-2">{label}</label>
    <input 
      type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className="w-full p-5 bg-slate-50 dark:bg-slate-800 rounded-2xl font-bold text-sm outline-none border-none focus:ring-2 ring-amber-500/20 transition-all"
    />
  </div>
);
