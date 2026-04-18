
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShoppingCart, Zap, ShieldCheck, ArrowRight, Tag, Check } from 'lucide-react';
import { Product } from '../../types';
import { useSolarStore } from '../../store/useSolarStore';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { addToCart } = useSolarStore();
  const [added, setAdded] = useState(false);

  const handleAddToCart = () => {
    addToCart(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ y: -10 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="group bg-white dark:bg-slate-900 border border-slate-100 dark:border-white/5 rounded-[2.5rem] overflow-hidden shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_40px_80px_-15px_rgba(0,0,0,0.1)] transition-all duration-500 flex flex-col h-full"
    >
      {/* Product Image Stage */}
      <div className="h-64 relative bg-slate-50 dark:bg-slate-950/40 flex items-center justify-center overflow-hidden">
        {/* Subtle Background Glow */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-from)_0%,_transparent_70%)] from-amber-500/5 dark:from-amber-500/10 pointer-events-none" />
        
        <motion.img 
          src={product.image || 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=400&q=80'} 
          alt={product.name} 
          className="w-full h-full object-contain p-12 z-10"
          whileHover={{ scale: 1.08 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        />
        
        {/* Floating Tags */}
        <div className="absolute top-6 left-6 flex flex-wrap gap-2 z-20">
          {product.labels.map((label, idx) => (
            <span 
              key={idx} 
              className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-md px-3 py-1.5 rounded-xl text-[8px] font-black uppercase tracking-[0.15em] text-slate-800 dark:text-white shadow-sm border border-white/20 dark:border-white/5"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="p-8 flex flex-col flex-1">
        <div className="mb-6 flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[9px] font-black text-amber-500 uppercase tracking-[0.2em] bg-amber-500/5 px-2.5 py-1 rounded-lg border border-amber-500/10">
              {product.brand}
            </span>
            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{product.category}</span>
          </div>
          
          <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tighter leading-tight mb-2 group-hover:text-amber-500 transition-colors duration-300">
            {product.name}
          </h3>

          {(product as any).installer_company_name && (
            <div className="mb-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
              Vendido por {(product as any).installer_company_name}
            </div>
          )}

          {/* Key Specs */}
          <div className="grid grid-cols-1 gap-2">
            {product.specs.slice(0, 2).map((spec, idx) => (
              <div key={idx} className="flex items-center justify-between py-2 border-b border-slate-50 dark:border-white/5 last:border-0">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{spec.label}</span>
                <span className="text-[11px] font-black text-slate-700 dark:text-slate-300">{spec.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Pricing & CTA */}
        <div className="pt-6 border-t border-slate-50 dark:border-white/5 flex flex-col gap-5">
          <div className="flex flex-col">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.25em] mb-1">Inversión Estimada</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-black text-slate-400">{product.currency}</span>
              <span className="text-3xl font-black text-slate-900 dark:text-white tracking-tighter">
                {product.price.toLocaleString()}
              </span>
            </div>
          </div>
          
          <motion.button 
            onClick={handleAddToCart}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`w-full py-4 px-6 rounded-2xl flex items-center justify-center gap-3 group/btn overflow-hidden transition-all duration-300 shadow-xl shadow-slate-900/10 dark:shadow-none relative ${added ? 'bg-emerald-500' : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'}`}
          >
            <AnimatePresence mode="wait">
              {added ? (
                <motion.div 
                  key="added"
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  className="relative z-10 flex items-center gap-3 text-white"
                >
                  <Check className="w-5 h-5" />
                  <span className="text-xs font-black uppercase tracking-[0.2em]">¡Añadido!</span>
                </motion.div>
              ) : (
                <motion.div 
                  key="idle"
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  className="relative z-10 flex items-center gap-3"
                >
                  <div className="absolute inset-0 bg-amber-500 -translate-x-full group-hover/btn:translate-x-0 transition-transform duration-500 ease-in-out" />
                  <div className="relative z-10 flex items-center gap-3 group-hover/btn:text-slate-900 transition-colors duration-300">
                    <ShoppingCart className="w-5 h-5 group-hover/btn:scale-110 transition-transform" />
                    <span className="text-xs font-black uppercase tracking-[0.2em]">Añadir al Carrito</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            
            {!added && (
              <ArrowRight className="w-4 h-4 relative z-10 opacity-0 -translate-x-4 group-hover/btn:opacity-100 group-hover/btn:translate-x-0 transition-all duration-300 group-hover/btn:text-slate-900" />
            )}
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};
