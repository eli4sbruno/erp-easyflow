import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/supabaseClient';
import { Icons } from './Icons';
import ModalPDV from '@/modules/vendas/components/ModalPDV';
import { dataLocalISO } from '@/services/exportUtils';
import { usePermissoes } from '@/contexts/PermissaoContext';

const CartIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"></path>
  </svg>
);

const BellIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path>
  </svg>
);

export default function Header({ setMobileOpen }) {
  const [time, setTime] = useState(new Date());
  const [showPDV, setShowPDV] = useState(false);
  const [showNotificacoes, setShowNotificacoes] = useState(false);
  const [alertas, setAlertas] = useState([]);
  const [carregandoAlertas, setCarregandoAlertas] = useState(false);
  const notifRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { pode, nichoAtual, moduloAtivo } = usePermissoes();
  const podePdv = pode('pdv.operar') && moduloAtivo('pdv');
  const podeFinanceiro = pode('financeiro.ver');
  const podeProducao = pode('producao.ver') && moduloAtivo('producao');
  const podeEstoque = pode('estoque.ver') && moduloAtivo('estoque');

  const activeRoute = location.pathname.split('/').filter(Boolean)[0] || 'dashboard';

  const carregarAlertas = useCallback(async () => {
    setCarregandoAlertas(true);
    try {
      const hoje = dataLocalISO();
      const [resContas, resOS, resProdutos] = await Promise.all([
        podeFinanceiro
          ? supabase
              .from('transacoes')
              .select('id, descricao, valor, data_vencimento, status')
              .eq('status', 'Pendente')
              .lte('data_vencimento', hoje)
              .limit(50)
          : Promise.resolve({ data: [] }),
        podeProducao
          ? supabase
              .from('producao')
              .select('id, solicitante_nome, data_conclusao, status')
              .in('status', ['Pendente', 'Em Andamento'])
              .lte('data_conclusao', hoje)
              .limit(50)
          : Promise.resolve({ data: [] }),
        podeEstoque
          ? supabase
              .from('produtos')
              .select('id, nome, categoria, quantidade_atual, estoque_minimo, ativo')
              .eq('ativo', true)
              .limit(500)
          : Promise.resolve({ data: [] }),
      ]);

      const lista = [];

      const contas = resContas.data || [];
      if (contas.length > 0) {
        const vencidas = contas.filter((c) => String(c.data_vencimento).slice(0, 10) < hoje).length;
        const venceHoje = contas.length - vencidas;
        lista.push({
          id: 'financeiro-vencimentos',
          rota: '/financeiro',
          cor: vencidas > 0 ? 'red' : 'amber',
          titulo:
            vencidas > 0
              ? `${vencidas} título(s) vencido(s) no Financeiro`
              : `${venceHoje} título(s) vence(m) hoje`,
          subtitulo:
            vencidas > 0 && venceHoje > 0
              ? `Mais ${venceHoje} vencendo hoje`
              : 'Clique para conferir pendências',
        });
      }

      const ordens = resOS.data || [];
      if (ordens.length > 0) {
        lista.push({
          id: 'producao-prazos',
          rota: '/producao',
          cor: 'amber',
          titulo: `${ordens.length} O.S. com prazo vencido ou para hoje`,
          subtitulo: 'Clique para abrir o quadro de Produção',
        });
      }

      const estoqueBaixo = (resProdutos.data || []).filter((p) => {
        const cat = String(p.categoria || '').trim().toLowerCase();
        if (cat === 'serviço' || cat === 'servico') return false;
        return Number(p.quantidade_atual || 0) <= Number(p.estoque_minimo ?? 5);
      });
      if (estoqueBaixo.length > 0) {
        lista.push({
          id: 'estoque-baixo',
          rota: '/estoque',
          cor: 'red',
          titulo: `${estoqueBaixo.length} item(ns) com estoque baixo/zerado`,
          subtitulo: estoqueBaixo
            .slice(0, 2)
            .map((p) => p.nome)
            .join(', '),
        });
      }

      setAlertas(lista);
    } catch (err) {
      console.warn('Aviso ao carregar notificações:', err);
    } finally {
      setCarregandoAlertas(false);
    }
  }, [podeFinanceiro, podeProducao, podeEstoque]);

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    carregarAlertas();
    const timerAlertas = setInterval(carregarAlertas, 180000);
    return () => clearInterval(timerAlertas);
  }, [carregarAlertas]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotificacoes(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!podePdv) return;
    const handleGlobalKeyDown = (e) => {
      if (e.key === 'F12' && !showPDV) {
        e.preventDefault();
        setShowPDV(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [showPDV, podePdv]);

  const titulos = {
    dashboard: 'Dashboard Geral',
    agenda: 'Agenda e Entregas',
    financeiro: 'Financeiro',
    producao: nichoAtual?.rotulos?.moduloProducaoHeader || 'Controle de Produção',
    vendas: 'Gestão de Vendas',
    clientes: 'Gestão de Clientes',
    estoque: 'Estoque de Materiais',
    configuracoes: 'Configurações do Sistema',
  };

  return (
    <>
      <header className="h-16 bg-white shadow-sm flex items-center justify-between px-4 md:px-8 border-b border-slate-200 z-30 shrink-0 print:hidden">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menu de navegação"
            className="md:hidden text-slate-600 hover:text-[#0F4C81] p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <Icons.Menu />
          </button>
          <h1 className="text-xl md:text-2xl font-semibold text-[#0F4C81]">
            {titulos[activeRoute] || 'ERP EasyFlow'}
          </h1>
        </div>

        <div className="flex items-center space-x-3 md:space-x-5">
          {podePdv && (
            <>
              <button
                type="button"
                onClick={() => setShowPDV(true)}
                className="hidden sm:flex items-center gap-2 bg-[#1B9C85] hover:bg-[#15806c] text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-colors active:scale-95"
                title="Abrir Frente de Caixa (F12)"
              >
                <CartIcon /> Caixa Rápido [F12]
              </button>

              <button
                type="button"
                onClick={() => setShowPDV(true)}
                aria-label="Abrir Caixa Rápido (PDV)"
                title="Abrir Frente de Caixa (F12)"
                className="sm:hidden flex items-center justify-center w-9 h-9 bg-[#1B9C85] hover:bg-[#15806c] text-white rounded-lg shadow-sm transition-colors active:scale-95"
              >
                <CartIcon />
              </button>
            </>
          )}

          {/* Central de Notificações */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                const proximo = !showNotificacoes;
                setShowNotificacoes(proximo);
                if (proximo) carregarAlertas();
              }}
              aria-label="Central de notificações"
              title="Alertas e vencimentos"
              className="relative p-2 rounded-lg text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100 transition-colors"
            >
              <BellIcon />
              {alertas.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E74C3C] text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                  {alertas.length}
                </span>
              )}
            </button>

            {showNotificacoes && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden z-50 animate-fade-in">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Central de Alertas
                  </span>
                  <button
                    type="button"
                    onClick={carregarAlertas}
                    className="text-xs font-semibold text-[#0F4C81] hover:underline"
                  >
                    Atualizar
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {carregandoAlertas ? (
                    <p className="p-4 text-center text-xs text-slate-500">Verificando alertas...</p>
                  ) : alertas.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-500">
                      Tudo em dia! Nenhum alerta pendente no momento.
                    </p>
                  ) : (
                    alertas.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setShowNotificacoes(false);
                          navigate(a.rota);
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-start gap-3"
                      >
                        <span
                          className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                            a.cor === 'red' ? 'bg-[#E74C3C]' : 'bg-amber-500'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800">{a.titulo}</p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{a.subtitulo}</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="hidden md:flex flex-col text-right">
            <span className="text-sm font-medium text-slate-700">
              {time.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </span>
            <span className="text-xs text-slate-500">
              {time.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          <div className="flex items-center gap-2 bg-green-50 px-3 py-1.5 rounded-full border border-green-100">
            <div className="w-2.5 h-2.5 rounded-full bg-[#1B9C85] animate-pulse"></div>
            <span className="text-xs font-semibold text-[#1B9C85] hidden sm:block">Sistema Online</span>
          </div>
        </div>
      </header>

      {podePdv && <ModalPDV isOpen={showPDV} onClose={() => setShowPDV(false)} />}
    </>
  );
}
