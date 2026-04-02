import React from "react";
import { MapPin, Phone } from "lucide-react";
import type { Installer } from "../../types";

/**
 * InstallerCard
 * -------------
 * Fixes:
 * - Export nombrado + default (evita error: "does not provide an export named InstallerCard").
 * - Nunca renderizar <img src=""> (warning + re-fetch raro del navegador).
 * - Soporta logo y teléfono (installer.image + installer.phone).
 */

export const InstallerCard: React.FC<{ installer: Installer }> = ({ installer }) => {
  const hasLogo = Boolean(installer.image && installer.image.trim().length > 0);
  const hasPhone = Boolean(installer.phone && installer.phone.trim().length > 0);

  return (
    <div className="rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 p-6 shadow-sm">
      <div className="flex items-start gap-4">
        {/* Logo / placeholder */}
        {hasLogo ? (
          <img
            src={installer.image as string}
            alt={installer.name}
            className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-white/10"
            loading="lazy"
          />
        ) : (
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 flex items-center justify-center">
            <span className="text-xs font-black text-slate-500">PV</span>
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-black text-lg text-slate-900 dark:text-white truncate">{installer.name}</h3>
          </div>

          <div className="mt-1 flex flex-col gap-1">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-300 text-sm font-bold">
              <MapPin className="w-4 h-4" />
              <span className="truncate">{installer.city}</span>
            </div>

            {hasPhone && (
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-300 text-sm font-bold">
                <Phone className="w-4 h-4" />
                <span className="truncate">{installer.phone}</span>
              </div>
            )}
          </div>

          {installer.description ? (
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 font-medium line-clamp-3">
              {installer.description}
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-400 font-bold">Instalador registrado en la plataforma.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default InstallerCard;
