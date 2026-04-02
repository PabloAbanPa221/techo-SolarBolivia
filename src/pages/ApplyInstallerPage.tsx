import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useSolarStore } from "../store/useSolarStore";
import { UserRole } from "../types";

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

const REQUIRED_DOCS: { type: DocType; label: string }[] = [
  { type: "nit", label: "NIT (PDF o imagen)" },
  { type: "ci", label: "CI del representante (PDF o imagen)" },
  { type: "matricula", label: "Matrícula / Registro (PDF o imagen)" },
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
    if (row.status === "approved") return <span className="text-emerald-600 font-black">Aprobado</span>;
    if (row.status === "rejected") return <span className="text-red-600 font-black">Rechazado</span>;
    return <span className="text-amber-600 font-black">Subido</span>;
  };

  // -------------------------
  // UI
  // -------------------------
  if (!emailConfirmed) {
    return (
      <div className="min-h-[calc(100vh-64px)] flex items-center justify-center px-6">
        <div className="max-w-md bg-white dark:bg-slate-900 p-8 rounded-2xl border border-slate-200 dark:border-white/10">
          <h2 className="text-xl font-black mb-3">Verifica tu correo</h2>
          <p className="text-slate-500 mb-6">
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
    <div className="min-h-[calc(100vh-64px)] px-6 py-16 bg-slate-50 dark:bg-slate-950">
      <AnimatePresence>
        {isSubmitting && (
          <motion.div
            key="submitting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[5000] bg-black/30 backdrop-blur-sm flex items-center justify-center"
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
            className="fixed inset-0 z-[5000] bg-black/30 backdrop-blur-sm flex items-center justify-center"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-3xl p-8 w-full max-w-sm shadow-2xl text-center"
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto mb-4">
                <span className="text-3xl">✓</span>
              </div>
              <div className="font-black text-xl mb-1">¡Postulación enviada!</div>
              <div className="text-slate-500 text-sm font-bold">Ahora aparece en el Panel Maestro para revisión.</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 p-10 rounded-3xl border border-slate-200 dark:border-white/10">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-black">Postulación de Instalador</h1>
            <p className="text-slate-500 font-medium">Sube tus documentos y envía la solicitud para revisión.</p>
          </div>

          {statusPill && (
            <div className={`px-4 py-2 rounded-full font-black text-xs ${statusPill.bg} ${statusPill.text}`}>
              {statusPill.label}
            </div>
          )}
        </div>

        {/* Estado visual (cliente) */}
        {installerRow && (
          <div className="mb-8 p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950/30">
            <div className="font-black mb-1">Estado de tu postulación</div>
            <div className="text-sm font-bold text-slate-600 dark:text-slate-300">
              {installerRow.status === "pending" && "Tu solicitud está en revisión. Te avisaremos cuando sea aprobada."}
              {installerRow.status === "approved" && "¡Aprobado! Cierra sesión e inicia otra vez si aún no ves el panel."}
              {installerRow.status === "rejected" && "Rechazada. Puedes contactar al admin para revisar observaciones."}
            </div>

            {installerRow.status === "approved" && (
              <button
                onClick={() => navigate("/dashboard", { replace: true })}
                className="mt-4 bg-amber-500 text-slate-950 px-4 py-2 rounded-xl font-black"
              >
                Ir a mi Panel
              </button>
            )}
          </div>
        )}

        {msg && (
          <div className="mb-6 p-4 rounded-xl bg-red-500/10 text-red-600 font-bold">{msg}</div>
        )}

        {/* FORM */}
        <div className="grid md:grid-cols-2 gap-6">
          <input
            className="p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
            placeholder="Empresa"
            value={companyName}
            disabled={!canEditApplication}
            onChange={(e) => setCompanyName(e.target.value)}
          />
          <input
            className="p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
            placeholder="Ciudad"
            value={city}
            disabled={!canEditApplication}
            onChange={(e) => setCity(e.target.value)}
          />
          <textarea
            className="md:col-span-2 p-4 rounded-xl border border-slate-200 dark:border-white/10 font-bold bg-white dark:bg-slate-950/40"
            placeholder="Descripción (opcional)"
            value={description}
            disabled={!canEditApplication}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* DOCUMENTOS */}
        <div className="mt-10 space-y-4">
          {REQUIRED_DOCS.map((d) => (
            <div key={d.type} className="flex items-center justify-between p-4 border border-slate-200 dark:border-white/10 rounded-2xl">
              <div>
                <div className="font-black">{d.label}</div>
                <div className="text-xs text-slate-500">
                  Estado: {docs[d.type] ? "Subido" : "Pendiente"} • Validación: {renderDocStatus(d.type)}
                </div>
                {docRows[d.type]?.notes && (
                  <div className="text-xs text-red-600 font-bold mt-1">Obs: {docRows[d.type]?.notes}</div>
                )}
              </div>

              <label className={`cursor-pointer px-4 py-2 rounded-xl font-black ${canEditApplication ? "bg-amber-500 text-slate-950" : "bg-slate-200 text-slate-500 cursor-not-allowed"}`}>
                Subir
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,image/*"
                  disabled={!canEditApplication}
                  onChange={async (e) => {
                    const inputEl = e.currentTarget as HTMLInputElement | null;
                    const file = inputEl?.files?.[0];
                    if (!file) return;

                    try {
                      await uploadDoc(d.type, file);
                    } catch (err: any) {
                      setMsg(err?.message ?? "Error subiendo documento.");
                    } finally {
                      if (inputEl) inputEl.value = "";
                    }
                  }}
                />
              </label>
            </div>
          ))}
        </div>

        {/* CAPTCHA opcional */}
        {SITE_KEY && (
          <div className="mt-10">
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-2 mb-2">
              Verificación anti-spam
            </div>
            <div ref={turnstileDivRef} />
            {!captchaToken && (
              <div className="text-xs text-slate-500 font-bold mt-2">Completa el captcha para habilitar el envío.</div>
            )}
          </div>
        )}

        <button
          onClick={submitApplication}
          disabled={isSubmitting || !requiredDocsOk || !companyName || !city || !canEditApplication || (SITE_KEY ? !captchaToken : false)}
          className="mt-10 w-full bg-slate-900 text-white py-4 rounded-xl font-black disabled:opacity-40"
        >
          {installerRow ? "Postulación registrada" : isSubmitting ? "Enviando..." : "Enviar postulación"}
        </button>

        <div className="mt-4 text-xs text-slate-500 font-bold">
          UID: {uid ?? "-"} {params.get("debug") ? ` | Captcha: ${captchaToken ? "OK" : "NO"}` : ""}
        </div>
      </div>
    </div>
  );
};

export default ApplyInstallerPage;
