import React, { useState, useEffect, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { supabase } from "@/supabaseClient";

import Login from "@/modules/login/Login";
import TelaAcessoPendente from "@/modules/login/TelaAcessoPendente";
import MainLayout from "@/components/common/MainLayout";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import FeedbackHost from "@/components/common/FeedbackHost";
import RotaProtegida from "@/components/common/RotaProtegida";
import { PermissaoProvider, usePermissoes } from "@/contexts/PermissaoContext";
import { primeiraRotaPermitida } from "@/services/permissoes";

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

function AreaAutenticada({ session, handleLogout }) {
  const { statusAcesso, carregandoAcesso, papel, permissoesExtras, configModulos, moduloAtivo, recarregarAcesso } = usePermissoes();

  if (carregandoAcesso) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F5F7FA]">
        <div className="flex flex-col items-center gap-4 text-slate-500">
          <div className="w-12 h-12 border-4 border-slate-200 border-t-[#0F4C81] rounded-full animate-spin"></div>
          <p className="font-medium">Verificando permissões...</p>
        </div>
      </div>
    );
  }

  if (statusAcesso === 'sem_acesso' || statusAcesso === 'inativo') {
    return (
      <TelaAcessoPendente
        email={session?.user?.email}
        statusAcesso={statusAcesso}
        onLogout={handleLogout}
        onRecarregar={recarregarAcesso}
      />
    );
  }

  const rotaInicial = primeiraRotaPermitida(papel, permissoesExtras, configModulos);

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Navigate to={rotaInicial} replace />} />
        <Route element={<MainLayout session={session} handleLogout={handleLogout} />}>
          <Route path="/" element={<Navigate to={rotaInicial} replace />} />
          <Route
            path="/dashboard"
            element={
              <RotaProtegida permissao="dashboard.ver">
                <Dashboard />
              </RotaProtegida>
            }
          />
          <Route
            path="/financeiro"
            element={
              <RotaProtegida permissao="financeiro.ver">
                <div className="max-w-7xl mx-auto h-full"><Financeiro /></div>
              </RotaProtegida>
            }
          />
          <Route
            path="/estoque"
            element={
              moduloAtivo('estoque') ? (
                <RotaProtegida permissao="estoque.ver">
                  <div className="max-w-7xl mx-auto h-full"><Estoque /></div>
                </RotaProtegida>
              ) : (
                <Navigate to={rotaInicial} replace />
              )
            }
          />
          <Route
            path="/vendas"
            element={
              <RotaProtegida permissao="vendas.ver">
                <div className="max-w-7xl mx-auto h-full"><Vendas /></div>
              </RotaProtegida>
            }
          />
          <Route
            path="/producao"
            element={
              PRODUCAO_ATIVA && moduloAtivo('producao') ? (
                <RotaProtegida permissao="producao.ver">
                  <div className="max-w-7xl mx-auto h-full"><Producao /></div>
                </RotaProtegida>
              ) : (
                <Navigate to={rotaInicial} replace />
              )
            }
          />
          <Route path="/agenda" element={<Agenda />} />
          <Route
            path="/clientes"
            element={
              <RotaProtegida permissao="clientes.ver">
                <div className="max-w-7xl mx-auto h-full"><Clientes /></div>
              </RotaProtegida>
            }
          />
          <Route
            path="/configuracoes"
            element={
              <RotaProtegida permissao="configuracoes.empresa">
                <div className="max-w-7xl mx-auto h-full"><Configuracoes /></div>
              </RotaProtegida>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to={rotaInicial} replace />} />
      </Routes>
    </Suspense>
  );
}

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
        {!session ? (
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        ) : (
          <PermissaoProvider session={session}>
            <AreaAutenticada session={session} handleLogout={handleLogout} />
          </PermissaoProvider>
        )}
      </Router>
    </ErrorBoundary>
  );
}
