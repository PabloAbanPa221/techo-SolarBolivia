import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { publicGetFollowup, publicListMessages, publicSendMessage } from '../lib/api/public';
import { motion } from 'framer-motion';

type Msg = { id: string; sender: 'guest' | 'installer' | 'admin'; content: string; created_at: string };

const containerAnim = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.25 } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.2 } },
};

export default function FollowupPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<any>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const safeToken = useMemo(() => (token ?? '').trim(), [token]);

  const refresh = async () => {
    if (!safeToken) return;
    const follow = await publicGetFollowup(safeToken);
    const msgs = await publicListMessages(safeToken);
    setInfo(follow);
    setMessages(msgs);
  };

  useEffect(() => {
    if (!safeToken) return;
    (async () => {
      setLoading(true);
      try {
        await refresh();
      } catch (e) {
        console.error(e);
        setInfo(null);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeToken]);

  const send = async () => {
    if (!safeToken) return;
    const content = text.trim();
    if (!content || sending) return;

    setSending(true);
    try {
      await publicSendMessage(safeToken, content);
      setText('');
      await refresh();
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="text-sm opacity-80">Cargando seguimiento…</div>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-950/50 p-6">
          <div className="text-lg font-semibold">Token inválido o expirado</div>
          <div className="mt-2 text-sm opacity-80">
            Verifica el enlace de seguimiento o solicita una nueva cotización.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-3xl mx-auto px-4 pt-20 pb-10 space-y-6">
        <motion.div {...containerAnim} className="rounded-2xl border border-slate-800 bg-slate-950/40 p-5">
          <div className="text-xs uppercase tracking-wider opacity-70">Seguimiento de cotización</div>
          <div className="mt-1 text-2xl font-semibold">{info.company_name}</div>
          <div className="mt-1 text-sm opacity-80">{info.city ?? 'Bolivia'}</div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="px-3 py-1 rounded-full text-xs border border-slate-800 bg-slate-950/50">
              Estado: <span className="font-medium">{info.status}</span>
            </span>
            {info.area_m2 != null && (
              <span className="px-3 py-1 rounded-full text-xs border border-slate-800 bg-slate-950/50">
                Área: <span className="font-medium">{Number(info.area_m2).toFixed(1)} m²</span>
              </span>
            )}
            {info.estimated_kwp != null && (
              <span className="px-3 py-1 rounded-full text-xs border border-slate-800 bg-slate-950/50">
                kWp: <span className="font-medium">{Number(info.estimated_kwp).toFixed(2)}</span>
              </span>
            )}
          </div>
          <div className="mt-4 text-xs opacity-60">
            * Este chat funciona sin login mediante un enlace único de seguimiento.
          </div>
        </motion.div>

        <motion.div {...containerAnim} className="rounded-2xl border border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-800 bg-slate-950/50">
            <div className="font-medium">Chat</div>
            <div className="text-xs opacity-70">Responde aquí y el instalador verá tu mensaje.</div>
          </div>

          <div className="p-4 space-y-3 max-h-[55vh] overflow-auto bg-slate-950">
            {messages.length === 0 && (
              <div className="text-sm opacity-70">Aún no hay mensajes. Puedes enviar el primero.</div>
            )}

            {messages.map((m) => {
              const isGuest = m.sender === 'guest';
              return (
                <div key={m.id} className={`flex ${isGuest ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={
                      `max-w-[85%] rounded-2xl px-4 py-2 text-sm leading-relaxed ` +
                      (isGuest
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-900/60 border border-slate-800')
                    }
                  >
                    <div>{m.content}</div>
                    <div className="mt-1 text-[10px] opacity-70">
                      {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-800 bg-slate-950/50 flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribe tu mensaje…"
              className="flex-1 rounded-xl border border-slate-800 bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-amber-500/40"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <button
              onClick={send}
              disabled={sending}
              className="rounded-xl px-4 py-2 text-sm font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition disabled:opacity-60"
            >
              {sending ? 'Enviando…' : 'Enviar'}
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
