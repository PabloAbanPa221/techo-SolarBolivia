import React from "react";
import { Link } from "react-router-dom";

const PartnersPage: React.FC = () => {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 px-6 py-16">
      <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-[2.5rem] p-10">
        <h1 className="text-4xl font-black text-slate-900 dark:text-white tracking-tighter">
          Programa de Socios Instaladores
        </h1>
        <p className="mt-4 text-slate-600 dark:text-slate-300 font-medium">
          Para evitar postulaciones maliciosas, la postulación requiere email verificado y documentos.
          Nuestro equipo revisa y aprueba manualmente.
        </p>

        <ul className="mt-6 space-y-2 text-slate-600 dark:text-slate-300 font-medium">
          <li>• Email verificado</li>
          <li>• NIT / Matrícula / CI representante</li>
          <li>• Revisión manual</li>
        </ul>

        <div className="mt-10 flex gap-3">
          <Link
            to="/apply-installer"
            className="bg-amber-500 text-slate-950 px-6 py-3 rounded-2xl font-black"
          >
            Postular ahora
          </Link>

          <Link
            to="/marketplace"
            className="px-6 py-3 rounded-2xl font-black border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200"
          >
            Volver
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PartnersPage;
