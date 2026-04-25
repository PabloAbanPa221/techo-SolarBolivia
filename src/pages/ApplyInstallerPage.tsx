import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useSolarStore } from "../store/useSolarStore";
import { UserRole } from "../types";
import {
  CheckCircle2,
  Upload,
  AlertCircle,
  Clock,
  XCircle,
  FileText,
  ChevronRight,
} from "lucide-react";

/**
 * POSTULACIÓN (PRO)
 * -----------------
 * Cambios clave:
 * 1) Si el usuario pierde sesión (logout) o deja de ser CUSTOMER => redirige fuera.
 * 2) Estado visual de postulación (pending/approved/rejected) + estado de documentos.
 * 3) Rate-limit (client-side) llamando RPC opcional `can_submit_installer_application`.
 * 4) CAPTCHA opcional (Cloudflare Turnstile) si configuras `VITE_TURNSTILE_SITE_KEY`.
 *
 * Requisitos DB para el modo PRO (ver SQL incluido en /SUPABASE_RATE_LIMIT_CAPTCHA.sql):
 * - Tabla installer_documents + policies (ya las tienes).
 * - Función can_submit_installer_application()
 * - Policies admin para listar/actualizar docs (para el panel maestro).
 */

// -------------------------
// Tipos de documentos
// -------------------------
type DocType = "nit" | "ci" | "matricula";

const REQUIRED_DOCS: { type: DocType; label: string; hint: string }[] = [
  { type: "nit", label: "NIT", hint: "Número de Identificación Tributaria (PDF o imagen)" },
  { type: "ci", label: "CI del representante", hint: "Cédula de identidad del representante legal (PDF o imagen)" },
  { type: "matricula", label: "Matrícula / Registro", hint: "Registro de comercio o matrícula (PDF o imagen)" },
];

type InstallerRow = {
  installer_id: string;
  status: "pending" | "approved" | "rejected";
  company_name?: string | null;
  city?: string | null;
};

type DocRow = {
  id: string;
  doc_type: DocType;
  file_path: string;
  status: "uploaded" | "approved" | "rejected";
  notes?: string | null;
  created_at: string;
};

const SITE_KEY = (import.meta as any).env?.VITE_TURNSTILE_SITE_KEY as string | undefined;

const ApplyInstallerPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  // store auth (fuente de verdad para UI)
  // ⚠️ Importante: NO uses selector que devuelva un objeto nuevo en cada render.
  // Eso dispara warnings de React 18 (getSnapshot) e incluso loops infinitos.
  const isLoggedIn = useSolarStore((s) => s.isLoggedIn);
  const user = useSolarStore((s) => s.user);

  // Estado sesión/confirmación
  const [uid, setUid] = useState<string | null>(null);
  const [emailConfirmed, setEmailConfirmed] = useState(false);

  // Estado de postulación/documentos en DB
  const [installerRow, setInstallerRow] = useState<InstallerRow | null>(null);
  const [docRows, setDocRows] = useState<Record<DocType, DocRow | null>>({
    nit: null,
    ci: null,
    matricula: null,
  });

  // Form
  const [companyName, setCompanyName] = useState("");
  const [city, setCity] = useState("");
  const [description, setDescription] = useState("");

  // doc_type -> file_path (para feedback inmediato)
  const [docs, setDocs] = useState<Record<string, string>>({});

  // uploading por tipo de doc (spinner individual)
  const [uploadingDoc, setUploadingDoc] = useState<DocType | null>(null);

  // Mensajes
  const [msg, setMsg] = useState<string>("");

  // UI: envío
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  // CAPTCHA
  const [captchaToken, setCaptchaToken] = useState<string>("");
  const turnstileWidgetId = useRef<string | null>(null);
  const turnstileDivRef = useRef<HTMLDivElement | null>(null);

  // -------------------------
  // Guards: si pierde sesión o rol => fuera
  // -------------------------
  useEffect(() => {
    if (!isLoggedIn || !user) {
      navigate("/login?next=/apply-installer&mode=signup", { replace: true });
      return;
    }
    // Solo CUSTOMER puede postular
    if (user.role !== UserRole.CUSTOMER) {
      if (user.role === UserRole.ADMIN) navigate("/admin", { replace: true });
      else if (user.role === UserRole.INSTALLER) navigate("/dashboard", { replace: true });
      else navigate("/marketplace", { replace: true });
    }
  }, [isLoggedIn, user, navigate]);

  // -------------------------
  // Al montar: validar sesión REAL y email_confirmed_at
  // -------------------------
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.user) {
        navigate("/login?next=/apply-installer&mode=signup", { replace: true });
        return;
      }
      const u = data.session.user;
      setUid(u.id);
      setEmailConfirmed(Boolean(u.email_confirmed_at));
    })();
  }, [navigate]);

  // -------------------------
  // Cargar estado de postulación + docs desde DB
  // -------------------------
  useEffect(() => {
    if (!uid) return;

    (async () => {
      // 1) Postulación (installers)
      const { data: inst, error: instErr } = await supabase
        .from("installers")
        .select("installer_id,status,company_name,city")
        .eq("auth_user_id", uid)
        .maybeSingle();

      if (!instErr && inst) {
        setInstallerRow(inst as any);
        setCompanyName((inst as any).company_name ?? "");
        setCity((inst as any).city ?? "");
      } else {
        setInstallerRow(null);
      }

      // 2) Último doc por tipo
      const { data: docsData, error: docsErr } = await supabase
        .from("installer_documents")
        .select("id,doc_type,file_path,status,notes,created_at")
        .eq("uploader_uid", uid)
        .order("created_at", { ascending: false });

      if (docsErr) return;

      const latest: Record<DocType, DocRow | null> = { nit: null, ci: null, matricula: null };
      const latestPath: Record<string, string> = {};

      for (const row of (docsData ?? []) as any[]) {
        const t = row.doc_type as DocType;
        if (!latest[t]) {
          latest[t] = row as DocRow;
          latestPath[t] = row.file_path;
        }
      }

      setDocRows(latest);
      setDocs((prev) => ({ ...prev, ...latestPath }));
    })();
  }, [uid]);

  // -------------------------
  // Reglas UI
  // -------------------------
  const requiredDocsOk = useMemo(() => REQUIRED_DOCS.every((d) => Boolean(docs[d.type])), [docs]);

  const canEditApplication = useMemo(() => {
    // Si ya existe postulación => no permitir re-enviar (tu DB tiene UNIQUE por auth_user_id)
    return !installerRow;
  }, [installerRow]);

  const statusPill = useMemo(() => {
    if (!installerRow) return null;
    const s = installerRow.status;
    if (s === "pending") return { bg: "bg-amber-500/10", text: "text-amber-600", label: "EN REVISIÓN" };
    if (s === "approved") return { bg: "bg-emerald-500/10", text: "text-emerald-600", label: "APROBADO" };
    return { bg: "bg-red-500/10", text: "text-red-600", label: "RECHAZADO" };
  }, [installerRow]);

  // -------------------------
  // Turnstile (CAPTCHA opcional)
  // -------------------------
  useEffect(() => {
    if (!SITE_KEY) return; // si no hay key, no renderizamos captcha
    if (!turnstileDivRef.current) return;

    // carga script 1 sola vez
    const existing = document.querySelector('script[data-turnstile="1"]');
    if (!existing) {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.defer = true;
      s.setAttribute("data-turnstile", "1");
      document.head.appendChild(s);
    }

    const tryRender = () => {
      // @ts-ignore
      const ts = (window as any).turnstile;
      if (!ts || !turnstileDivRef.current) return false;

      // evita doble render
      if (turnstileWidgetId.current) return true;

      const widgetId = ts.render(turnstileDivRef.current, {
        sitekey: SITE_KEY,
        theme: "light",
        callback: (token: string) => setCaptchaToken(token),
        "expired-callback": () => setCaptchaToken(""),
        "error-callback": () => setCaptchaToken(""),
      });

      turnstileWidgetId.current = widgetId;
      return true;
    };

    // intenta render repetidamente hasta que el script cargue
    const t = setInterval(() => {
      const ok = tryRender();
      if (ok) clearInterval(t);
    }, 250);

    return () => clearInterval(t);
  }, []);

  // -------------------------
  // SUBIR DOCUMENTO
  // -------------------------
  const uploadDoc = async (docType: DocType, file: File) => {
    setMsg("");

    const { data: sessionData, error: sessErr } = await supabase.auth.getSession();
    if (sessErr) throw sessErr;
    const u = sessionData.session?.user;
    if (!u) throw new Error("Sesión no válida. Vuelve a iniciar sesión.");

    // límites básicos (anti-abuso en frontend)
    const maxMb = 6;
    if (file.size > maxMb * 1024 * 1024) {
      throw new Error(`El archivo supera ${maxMb}MB. Reduce el tamaño e intenta de nuevo.`);
    }

    const safeName = file.name.replace(/[^\w.\-]+/g, "_");
    const path = `${u.id}/${docType}/${Date.now()}_${safeName}`;

    const { error: upErr } = await supabase.storage.from("installer-docs").upload(path, file, {
      upsert: false,
      contentType: file.type || "application/octet-stream",
    });
    if (upErr) throw upErr;

    const { error: insErr } = await supabase.from("installer_documents").insert({
      uploader_uid: u.id,
      doc_type: docType,
      file_path: path,
      status: "uploaded",
    });
    if (insErr) throw insErr;

    setDocs((prev) => ({ ...prev, [docType]: path }));

    // refrescar estado
    if (uid) {
      const { data: docsData } = await supabase
        .from("installer_documents")
        .select("id,doc_type,file_path,status,notes,created_at")
        .eq("uploader_uid", uid)
        .order("created_at", { ascending: false });

      const latest: Record<DocType, DocRow | null> = { nit: null, ci: null, matricula: null };
      for (const row of (docsData ?? []) as any[]) {
        const t = row.doc_type as DocType;
        if (!latest[t]) latest[t] = row as DocRow;
      }
      setDocRows(latest);
    }
  };

  // -------------------------
  // ENVIAR POSTULACIÓN
  // -------------------------
  const submitApplication = async () => {
    try {
      setMsg("");
      setShowSuccess(false);
      setIsSubmitting(true);

      if (!emailConfirmed) {
        setMsg("Debes verificar tu correo antes de postular.");
        return;
      }

      if (!companyName.trim() || !city.trim()) {
        setMsg("Completa Empresa y Ciudad.");
        return;
      }

      if (!requiredDocsOk) {
        setMsg("Debes subir todos los documentos obligatorios.");
        return;
      }

      if (!canEditApplication) {
        setMsg("Ya tienes una postulación registrada. Revisa su estado arriba.");
        return;
      }

      // CAPTCHA opcional: si tienes SITE_KEY configurada, exigimos token
      if (SITE_KEY && !captchaToken) {
        setMsg("Completa el captcha para continuar.");
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const u = sessionData.session?.user;
      if (!u) throw new Error("Sesión inválida.");

      // Rate-limit server-side (si existe el RPC)
      // - Si el RPC no existe, no bloqueamos (para no romper tu app), pero te dejamos el SQL listo.
      const { data: canSubmit, error: rlErr } = await supabase.rpc("can_submit_installer_application");
      if (rlErr) {
        console.warn("rate-limit rpc not available yet:", rlErr?.message);
      } else if (canSubmit === false) {
        setMsg("Demasiados intentos. Espera un rato antes de volver a postular.");
        return;
      }

      // (Opcional) verificar captcha en backend (Edge Function)
      // Si no está desplegada, no rompemos el flujo.
      if (SITE_KEY && captchaToken) {
        const { error: capErr } = await supabase.functions.invoke("verify-turnstile", {
          body: { token: captchaToken },
        });
        if (capErr) {
          console.warn("captcha verify function not deployed:", capErr.message);
          // Si quieres forzarlo, cambia a: throw new Error("Captcha inválido");
        }
      }

      // Insert real
      const { error: insErr } = await supabase.from("installers").insert({
        auth_user_id: u.id,
        company_name: companyName,
        city,
        description: description || null,
        status: "pending",
        verified: false,
        rating_avg: 0,
        rating_count: 0,
      });

      if (insErr) throw insErr;

      setShowSuccess(true);

      // refrescar estado local para que se vea en UI al instante
      const { data: inst2 } = await supabase
        .from("installers")
        .select("installer_id,status,company_name,city")
        .eq("auth_user_id", u.id)
        .maybeSingle();
      if (inst2) setInstallerRow(inst2 as any);

      setTimeout(() => {
        navigate("/marketplace", { replace: true });
      }, 1200);
    } catch (err: any) {
      setMsg(err?.message ?? "No se pudo enviar la postulación.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------
  // UI helpers
  // -------------------------
  const renderDocStatus = (t: DocType) => {
    const row = docRows[t];
    if (!row) return <span className="text-slate-500 font-bold">Pendiente</span>;
    if (row.status === "approved") return <span className="text-emerald-600 font-black">Aprobado ✓</span>;
    if (row.status === "rejected") return <span className="text-red-600 font-black">Rechazado</span>;
    return <span className="text-amber-600 font-black">Subido</span>;
  };

  // -------------------------
  // UI
  // -------------------------
  if (!emailConfirmed) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 md:px-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-white/10">
          <AlertCircle className="w-8 h-8 text-amber-500 mb-4" />
          <h2 className="text-xl font-black mb-3">Verifica tu correo</h2>
          <p className="text-slate-500 mb-6 text-sm">
            Para evitar abusos, debes confirmar tu email antes de postular. Si ya lo confirmaste, cierra sesión e inicia
            sesión otra vez para refrescar la sesión.
          </p>
          <button onClick={() => navigate("/login")} className="w-full bg-slate-900 text-white py-3 rounded-xl font-black">
            Ir a Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] px-4 md:px-6 py-10 md:py-16 bg-slate-50 dark:bg-slate-950">
      {/* ── Overlays de proceso ── */}
      <AnimatePresence>
        {isSubmitting && (
          <motion.div
            key="submitting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[5000] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-8 w-full max-w-sm shadow-2xl"
            >
              <div className="font-black text-xl mb-2">Enviando postulación...</div>
              <div className="text-slate-500 text-sm font-bold">Validando datos y guardando información.</div>
              <div className="mt-6 h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <motion.div
                  initial={{ x: "-60%" }}
                  animate={{ x: "100%" }}
                  transition={{ repeat: Infinity, duration: 1.1, ease: "easeInOut" }}
                  className="h-full w-1/2 bg-amber-500"
                />
              </div>
            </motion.div>
          </motion.div>
        )}

        {showSuccess && !isSubmitting && (
          <motion.div
            key="success"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[5000] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-8 w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="font-black text-xl mb-1">¡Postulación enviada!</div>
              <div className="text-slate-500 text-sm font-bold">Ahora aparece en el Panel Maestro para revisión.</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Contenido principal ── */}
      <div className="max-w-3xl mx-auto">

        {/* Cabecera + pill de estado */}
        <div className="bg-white dark:bg-slate-900 p-6 md:p-10 rounded-3xl border border-slate-200 dark:border-white/10 mb-6">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div>
              <h1 className="text-2xl md:text-3xl font-black">Postulación de Instalador</h1>
              <p className="text-slate-500 font-medium text-sm mt-1">
                Sube tus documentos y envía la solicitud para revisión.
              </p>
            </div>

            {statusPill && (
              <div className={`shrink-0 px-3 md:px-4 py-1.5 md:py-2 rounded-full font-black text-xs ${statusPill.bg} ${statusPill.text}`}>
                {statusPill.label}
              </div>
            )}
          </div>

          {/* Banner estado de postulación */}
          {installerRow && (
            <div className={`mt-5 p-4 rounded-2xl border flex items-start gap-3 ${
              installerRow.status === "pending"
                ? "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/40"
                : installerRow.status === "approved"
                ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/40"
                : "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40"
            }`}>
              {installerRow.status === "pending" && <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />}
              {installerRow.status === "approved" && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />}
              {installerRow.status === "rejected" && <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />}
              <div>
                <div className={`font-black text-sm ${
                  installerRow.status === "pending" ? "text-amber-700 dark:text-amber-400"
                  : installerRow.status === "approved" ? "text-emerald-700 dark:text-emerald-400"
                  : "text-red-700 dark:text-red-400"
                }`}>
                  {installerRow.status === "pending" && "Tu solicitud está en revisión. Te avisaremos cuando sea aprobada."}
                  {installerRow.status === "approved" && "¡Aprobado! Cierra sesión e inicia otra vez si aún no ves el panel."}
                  {installerRow.status === "rejected" && "Rechazada. Puedes contactar al admin para revisar observaciones."}
                </div>

                {installerRow.status === "approved" && (
                  <button
                    onClick={() => navigate("/dashboard", { replace: true })}
                    className="mt-3 flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-2 rounded-xl font-black text-sm"
                  >
                    Ir a mi Panel <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Error global */}
        {msg && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-200 dark:border-red-900/40 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <span className="text-red-600 font-bold text-sm">{msg}</span>
          </div>
        )}

        {/* ── Formulario principal ── */}
        <div className="bg-white dark:bg-slate-900 p-6 md:p-10 rounded-3xl border border-slate-200 dark:border-white/10 mb-6">
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500 mb-5">
            Información de la empresa
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Empresa *
              </label>
              <input
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40 text-sm placeholder:text-slate-400 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="Ej: SolarTech Bolivia S.R.L."
                value={companyName}
                disabled={!canEditApplication}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Ciudad *
              </label>
              <input
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40 text-sm placeholder:text-slate-400 disabled:opacity-50 disabled:cursor-not-allowed"
                placeholder="Ej: Santa Cruz, La Paz, Cochabamba…"
                value={city}
                disabled={!canEditApplication}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-black uppercase tracking-widest text-slate-400 mb-2 ml-1">
                Descripción (opcional)
              </label>
              <textarea
                className="w-full p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40 text-sm h-28 placeholder:text-slate-400 disabled:opacity-50 disabled:cursor-not-allowed resize-none"
                placeholder="Describe tu empresa, experiencia, servicios ofrecidos…"
                value={description}
                disabled={!canEditApplication}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* ── Documentos ── */}
        <div className="bg-white dark:bg-slate-900 p-6 md:p-10 rounded-3xl border border-slate-200 dark:border-white/10 mb-6">
          <div className="mb-5">
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500 mb-1">
              Documentos requeridos
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Sube los 3 documentos en formato PDF o imagen (máx. 6MB c/u).
            </p>
          </div>

          <div className="space-y-3">
            {REQUIRED_DOCS.map((d) => {
              const isUploaded = Boolean(docs[d.type]);
              const isUploading = uploadingDoc === d.type;
              const row = docRows[d.type];

              return (
                <div
                  key={d.type}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border rounded-2xl transition-colors ${
                    isUploaded
                      ? "border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/10"
                      : "border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/20"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      isUploaded ? "bg-emerald-500/10" : "bg-slate-200 dark:bg-slate-800"
                    }`}>
                      {isUploaded
                        ? <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        : <FileText className="w-4 h-4 text-slate-400" />}
                    </div>
                    <div>
                      <div className="font-black text-slate-900 dark:text-white text-sm">{d.label}</div>
                      <div className="text-xs text-slate-500 font-medium mt-0.5">{d.hint}</div>
                      <div className="text-xs mt-1">
                        Estado: {docs[d.type] ? renderDocStatus(d.type) : <span className="text-slate-500 font-bold">Pendiente</span>}
                      </div>
                      {row?.notes && (
                        <div className="text-xs text-red-600 font-bold mt-1 flex items-start gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0 mt-0.5" />
                          Obs: {row.notes}
                        </div>
                      )}
                    </div>
                  </div>

                  <label
                    className={`shrink-0 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs transition-all ${
                      canEditApplication && !isUploading
                        ? isUploaded
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-500/10 hover:text-amber-600 cursor-pointer"
                          : "bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                        : "bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    {isUploading ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        Subiendo…
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        {isUploaded ? "Reemplazar" : "Subir"}
                      </>
                    )}
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,image/*"
                      disabled={!canEditApplication || isUploading}
                      onChange={async (e) => {
                        const inputEl = e.currentTarget as HTMLInputElement | null;
                        const file = inputEl?.files?.[0];
                        if (!file) return;
                        setUploadingDoc(d.type);
                        try {
                          await uploadDoc(d.type, file);
                        } catch (err: any) {
                          setMsg(err?.message ?? "Error subiendo documento.");
                        } finally {
                          setUploadingDoc(null);
                          if (inputEl) inputEl.value = "";
                        }
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          {/* Barra de progreso de documentos */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2">
              <span>Documentos completados</span>
              <span>{REQUIRED_DOCS.filter((d) => docs[d.type]).length} / {REQUIRED_DOCS.length}</span>
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-500"
                style={{
                  width: `${(REQUIRED_DOCS.filter((d) => docs[d.type]).length / REQUIRED_DOCS.length) * 100}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* ── CAPTCHA opcional ── */}
        {SITE_KEY && (
          <div className="bg-white dark:bg-slate-900 p-6 md:p-8 rounded-3xl border border-slate-200 dark:border-white/10 mb-6">
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">
              Verificación anti-spam
            </div>
            <div ref={turnstileDivRef} />
            {!captchaToken && (
              <div className="text-xs text-slate-500 font-bold mt-2">
                Completa el captcha para habilitar el envío.
              </div>
            )}
          </div>
        )}

        {/* ── Botón enviar ── */}
        <button
          onClick={submitApplication}
          disabled={
            isSubmitting ||
            !requiredDocsOk ||
            !companyName.trim() ||
            !city.trim() ||
            !canEditApplication ||
            (SITE_KEY ? !captchaToken : false)
          }
          className="w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-4 rounded-2xl font-black text-base disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.01] transition-all"
        >
          {installerRow ? "Postulación registrada" : isSubmitting ? "Enviando..." : "Enviar postulación"}
        </button>

        <div className="mt-4 text-xs text-slate-500 font-bold text-center">
          UID: {uid ?? "-"} {params.get("debug") ? ` | Captcha: ${captchaToken ? "OK" : "NO"}` : ""}
        </div>
      </div>
    </div>
  );
};

export default ApplyInstallerPage;
