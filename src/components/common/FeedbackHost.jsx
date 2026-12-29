import React, { useEffect, useState, useCallback } from 'react';
import { subscribeToast, subscribeConfirm } from '@/services/feedback';

const TOAST_STYLES = {
  success: {
    box: 'bg-white border-l-4 border-l-[#1B9C85] border-slate-200 text-slate-800',
    iconWrap: 'bg-emerald-50 text-[#1B9C85]',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
  error: {
    box: 'bg-white border-l-4 border-l-[#E74C3C] border-slate-200 text-slate-800',
    iconWrap: 'bg-red-50 text-[#E74C3C]',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  warning: {
    box: 'bg-white border-l-4 border-l-amber-500 border-slate-200 text-slate-800',
    iconWrap: 'bg-amber-50 text-amber-600',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
      </svg>
    ),
  },
  info: {
    box: 'bg-white border-l-4 border-l-[#0F4C81] border-slate-200 text-slate-800',
    iconWrap: 'bg-blue-50 text-[#0F4C81]',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
};

export default function FeedbackHost() {
  const [toasts, setToasts] = useState([]);
  const [confirmQueue, setConfirmQueue] = useState([]);

  const removerToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const unsubToast = subscribeToast((item) => {
      setToasts((prev) => [...prev.slice(-4), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, item.duration || 4500);
    });

    const unsubConfirm = subscribeConfirm((payload) => {
      setConfirmQueue((prev) => [...prev, payload]);
    });

    return () => {
      unsubToast();
      unsubConfirm();
    };
  }, []);

  const currentConfirm = confirmQueue[0] || null;

  const responderConfirm = useCallback((accepted) => {
    setConfirmQueue((prev) => {
      if (prev.length === 0) return prev;
      const [head, ...rest] = prev;
      head.resolve(accepted);
      return rest;
    });
  }, []);

  useEffect(() => {
    if (!currentConfirm) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        responderConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentConfirm, responderConfirm]);

  const confirmBtnClass =
    currentConfirm?.variant === 'primary'
      ? 'bg-[#0F4C81] hover:bg-[#0a3863] text-white'
      : currentConfirm?.variant === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'bg-[#E74C3C] hover:bg-red-700 text-white';

  return (
    <>
      {/* Pilha de Toasts */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 z-[10050] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none print:hidden"
      >
        {toasts.map((t) => {
          const st = TOAST_STYLES[t.type] || TOAST_STYLES.info;
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border shadow-lg animate-fade-in ${st.box}`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${st.iconWrap}`}>
                {st.icon}
              </div>
              <p className="text-sm font-medium leading-snug flex-1 whitespace-pre-line pt-0.5">
                {t.message}
              </p>
              <button
                type="button"
                onClick={() => removerToast(t.id)}
                aria-label="Fechar notificação"
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md transition-colors shrink-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal de Confirmação Global */}
      {currentConfirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
          className="fixed inset-0 z-[10060] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 print:hidden animate-fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) responderConfirm(false);
          }}
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-6">
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    currentConfirm.variant === 'primary'
                      ? 'bg-blue-50 text-[#0F4C81]'
                      : currentConfirm.variant === 'warning'
                        ? 'bg-amber-50 text-amber-600'
                        : 'bg-red-50 text-[#E74C3C]'
                  }`}
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <h3 id="confirm-dialog-title" className="text-base font-bold text-slate-800">
                    {currentConfirm.title}
                  </h3>
                  <p id="confirm-dialog-desc" className="text-sm text-slate-600 mt-1.5 whitespace-pre-line leading-relaxed">
                    {currentConfirm.message}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => responderConfirm(false)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 transition-colors"
              >
                {currentConfirm.cancelText}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => responderConfirm(true)}
                className={`px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-colors ${confirmBtnClass}`}
              >
                {currentConfirm.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
