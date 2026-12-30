import React, { useState, useEffect, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from "@/supabaseClient";

import Login from "@/modules/login/Login";
import MainLayout from "@/components/common/MainLayout";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import FeedbackHost from "@/components/common/FeedbackHost";

// Code splitting por módulo (reduz o bundle inicial)
const Dashboard = lazy(() => import("@/modules/dashboard/Dashboard"));
const Financeiro = lazy(() => import("@/modules/financeiro/Financeiro"));
const Clientes = lazy(() => import("@/modules/clientes/Clientes"));
const Estoque = lazy(() => import("@/modules/estoque/Estoque"));
const Vendas = lazy(() => import("@/modules/vendas/Vendas"));
const Producao = lazy(() => import("@/modules/producao/Producao"));
const Agenda = lazy(() => import("@/modules/agenda/Agenda"));
const Configuracoes = lazy(() => import("@/modules/configuracoes/Configuracoes"));

const PRODUCAO_ATIVA = true;

const PageLoader = () => (
  <div className="flex items-center justify-center py-20">
    <div className="flex flex-col items-center gap-3 text-slate-500">
      <div className="w-9 h-9 border-4 border-slate-200 border-t-[#0F4C81] rounded-full animate-spin"></div>
      <p className="text-sm font-medium">Carregando módulo...</p>
    </div>
  </div>
);

export default function App() {
  const [session, setSession] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setSession(session);
      })
      .catch((err) => {
        console.error("Erro ao verificar sessão:", err);
      })
      .finally(() => {
        setIsCheckingSession(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setIsRecoveryMode(false);
  };

  if (isCheckingSession) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-4 text-slate-500">
          <div className="w-12 h-12 border-4 border-slate-200 border-t-[#0F4C81] rounded-full animate-spin"></div>
          <p className="font-medium">Carregando o sistema...</p>
        </div>
      </div>
    );
  }

  if (isRecoveryMode) {
    return (
      <ErrorBoundary>
        <FeedbackHost />
        <Login
          isRecoveryMode={true}
          onRecoveryDone={() => setIsRecoveryMode(false)}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <FeedbackHost />
      <Router>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route
              path="/login"
              element={!session ? <Login /> : <Navigate to="/dashboard" replace />}
            />

            <Route
              element={session ? <MainLayout session={session} handleLogout={handleLogout} /> : <Navigate to="/login" replace />}
            >
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/financeiro" element={<div className="max-w-7xl mx-auto h-full"><Financeiro /></div>} />
              <Route path="/estoque" element={<div className="max-w-7xl mx-auto h-full"><Estoque /></div>} />
              <Route path="/vendas" element={<div className="max-w-7xl mx-auto h-full"><Vendas /></div>} />
              <Route
                path="/producao"
                element={
                  PRODUCAO_ATIVA
                    ? <div className="max-w-7xl mx-auto h-full"><Producao /></div>
                    : <Navigate to="/dashboard" replace />
                }
              />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/clientes" element={<div className="max-w-7xl mx-auto h-full"><Clientes /></div>} />
              <Route path="/configuracoes" element={<div className="max-w-7xl mx-auto h-full"><Configuracoes /></div>} />
            </Route>

            <Route path="*" element={<Navigate to={session ? "/dashboard" : "/login"} replace />} />
          </Routes>
        </Suspense>
      </Router>
    </ErrorBoundary>
  );
}
