import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from "@/supabaseClient";
import { usePermissoes } from "@/contexts/PermissaoContext";

// Importação dos Modais para as Ações Rápidas
import ModalPedidoVenda from "@/modules/vendas/components/ModalPedidoVenda";
import ModalPagamento from "@/modules/financeiro/components/ModalPagamento";
import ModalNovaOS from "@/modules/producao/components/ModalNovaOS";

// --- Ícones Principais ---
const SalesIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>;
const OSIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>;
const FinanceIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>;
const StockIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>;

// --- Ícones Secundários ---
const TrendingUpIcon = () => <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>;
const TrendingDownIcon = () => <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 17h8m0 0v-8m0 8l-8-8-4 4-6-6"></path></svg>;
const RefreshIcon = ({ spinning }) => (
  <svg className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
  </svg>
);

const MiniChartDecoration = () => (
  <div className="absolute bottom-0 right-4 flex items-end gap-1 opacity-15 pointer-events-none text-slate-400">
    <div className="w-2.5 h-4 bg-current rounded-t-[2px]"></div>
    <div className="w-2.5 h-7 bg-current rounded-t-[2px]"></div>
    <div className="w-2.5 h-12 bg-current rounded-t-[2px]"></div>
    <div className="w-2.5 h-9 bg-current rounded-t-[2px]"></div>
    <div className="w-2.5 h-16 bg-current rounded-t-[2px]"></div>
  </div>
);

const calcularVariacaoPct = (atual, anterior) => {
  const numAtual = Number(atual || 0);
  const numAnterior = Number(anterior || 0);
  if (numAnterior === 0) return null;
  return ((numAtual - numAnterior) / Math.abs(numAnterior)) * 100;
};

const formatarVariacao = (pct) => {
  if (pct === null || Number.isNaN(pct)) return 'Mês atual';
  const sinal = pct > 0 ? '+' : '';
  return `${sinal}${pct.toFixed(0)}% vs. mês ant.`;
};

const isStatusCancelado = (status) => {
  const st = String(status || '').trim().toLowerCase();
  return st === 'cancelada' || st === 'cancelado' || st === 'estornado';
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { pode } = usePermissoes();
  const podeVerFinanceiro = pode('dashboard.ver_financeiro');
  const podeVerVendas = pode('vendas.ver');
  const podeCriarVenda = pode('vendas.criar_editar');
  const podeLancarCaixa = pode('financeiro.lancar');
  const podeCriarOS = pode('producao.editar');

  const [userName, setUserName] = useState('Usuário');
  const [isLoading, setIsLoading] = useState(true);
  const [erroCarga, setErroCarga] = useState('');
  const syncTimeoutRef = useRef(null);
  const reqIdRef = useRef(0);

  const [isModalVendaOpen, setIsModalVendaOpen] = useState(false);
  const [isModalPagamentoOpen, setIsModalPagamentoOpen] = useState(false);
  const [isModalOSOpen, setIsModalOSOpen] = useState(false);

  const [kpis, setKpis] = useState({
    vendasMes: 0,
    vendasMesAnterior: null,
    osPendentes: 0,
    saldoMensal: 0,
    saldoMesAnterior: null,
    alertasEstoque: 0
  });

  const [ultimasVendas, setUltimasVendas] = useState([]);

  const fetchDashboardData = useCallback(async ({ silencioso = false } = {}) => {
    const reqId = ++reqIdRef.current;
    if (!silencioso) setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (reqId !== reqIdRef.current) return;

      if (user?.user_metadata?.full_name) {
        setUserName(user.user_metadata.full_name);
      } else if (user?.email) {
        setUserName(user.email.split('@')[0]);
      }

      const hoje = new Date();
      const primeiroDiaMes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-01T00:00:00`;

      const [
        { data: summary, error: summaryError },
        { count: osCount, error: osError },
        { data: ultimosPedidos, error: pedidosError },
        { data: ultimasTransacoes, error: transacoesError },
      ] = await Promise.all([
        supabase.rpc('get_dashboard_summary', { mes_inicio: primeiroDiaMes }),
        supabase
          .from('producao')
          .select('*', { count: 'exact', head: true })
          .in('status', ['Pendente', 'Em Andamento']),
        supabase
          .from('vendas')
          .select('id, servico, valor_total, status, created_at, clientes(nome_razao)')
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('transacoes')
          .select('id, cliente, descricao, valor, status, created_at')
          .eq('tipo', 'receita')
          .is('venda_id', null)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      if (reqId !== reqIdRef.current) return;

      if (summaryError) console.error("Erro ao buscar resumo na RPC:", summaryError);
      if (osError) console.error("Erro ao buscar contagem de O.S:", osError);
      if (pedidosError) console.error("Erro ao buscar pedidos recentes:", pedidosError);
      if (transacoesError) console.error("Erro ao buscar transações recentes:", transacoesError);

      if (summaryError || osError || pedidosError || transacoesError) {
        setErroCarga('Alguns indicadores não puderam ser atualizados. Tente atualizar novamente.');
      } else {
        setErroCarga('');
      }

      const listaPedidos = (ultimosPedidos || [])
        .filter((v) => !isStatusCancelado(v.status))
        .map((v) => ({
          id: `pedido-${v.id}`,
          origem: 'Pedido',
          cliente: v.clientes?.nome_razao || 'Sem Nome',
          servico: v.servico || 'Pedido de Venda',
          valor_total: v.valor_total,
          status: v.status,
          data: new Date(v.created_at)
        }));

      const listaPdv = (ultimasTransacoes || [])
        .filter((t) => !isStatusCancelado(t.status))
        .map((t) => {
          const desc = String(t.descricao || '');
          const isPdv = desc.toLowerCase().includes('pdv') || desc.toLowerCase().includes('caixa rápido');
          return {
            id: `trans-${t.id}`,
            origem: isPdv ? 'PDV' : 'Financeiro',
            cliente: t.cliente || 'Cliente Balcão',
            servico: t.descricao || 'Receita Direta',
            valor_total: t.valor,
            status: t.status === 'Pago' ? 'Concluído' : t.status,
            data: new Date(t.created_at)
          };
        });

      if (!pedidosError && !transacoesError) {
        const mesclado = [...listaPedidos, ...listaPdv]
          .sort((a, b) => b.data - a.data)
          .slice(0, 5);
        setUltimasVendas(mesclado);
      }

      setKpis((prev) => ({
        vendasMes: summaryError ? prev.vendasMes : (summary?.faturamento_total || 0),
        vendasMesAnterior: summaryError ? prev.vendasMesAnterior : (summary?.faturamento_mes_anterior ?? null),
        osPendentes: osError ? prev.osPendentes : (osCount || 0),
        saldoMensal: summaryError ? prev.saldoMensal : (summary?.saldo_liquido || 0),
        saldoMesAnterior: summaryError ? prev.saldoMesAnterior : (summary?.saldo_mes_anterior ?? null),
        alertasEstoque: summaryError ? prev.alertasEstoque : (summary?.alertas_estoque || 0),
      }));
    } catch (error) {
      if (reqId !== reqIdRef.current) return;
      console.error("Erro ao carregar Dashboard:", error);
      setErroCarga('Erro de conexão ao carregar o Dashboard.');
    } finally {
      if (reqId === reqIdRef.current && !silencioso) setIsLoading(false);
    }
  }, []);

  const agendarSincronizacao = useCallback(() => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      fetchDashboardData({ silencioso: true });
    }, 300);
  }, [fetchDashboardData]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // --- SUPABASE REALTIME ---
  useEffect(() => {
    const channel = supabase
      .channel('dashboard-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendas' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transacoes' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'producao' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'produtos' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'estoque_saldos' }, agendarSincronizacao)
      .subscribe();

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      supabase.removeChannel(channel);
    };
  }, [agendarSincronizacao]);

  const formatarMoeda = (valor) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);

  const getStatusColor = (status) => {
    switch (status) {
      case 'Orçamento':
        return 'bg-slate-100 text-slate-600';
      case 'Aguardando Aprovação':
        return 'bg-amber-100 text-amber-700';
      case 'Em Andamento':
      case 'Em Produção':
        return 'bg-blue-100 text-blue-700';
      case 'Pronto':
        return 'bg-indigo-100 text-indigo-700';
      case 'Entregue':
      case 'Concluído':
        return 'bg-green-100 text-green-700';
      case 'Pendente':
        return 'bg-yellow-100 text-yellow-700';
      case 'Cancelada':
      case 'Cancelado':
      case 'Estornado':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-slate-100 text-slate-800';
    }
  };

  const pctVendas = calcularVariacaoPct(kpis.vendasMes, kpis.vendasMesAnterior);
  const pctSaldo = calcularVariacaoPct(kpis.saldoMensal, kpis.saldoMesAnterior);

  return (
    <div className="space-y-6 animate-fade-in pb-20 w-full">

      {/* CABEÇALHO */}
      <div className="flex items-center justify-between gap-4 mb-2">
        <p className="text-slate-500 font-medium text-lg">
          Bem-vindo de volta, <span className="font-bold text-[#0F4C81]">{userName}</span>
        </p>
        <button
          type="button"
          onClick={() => fetchDashboardData()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <RefreshIcon spinning={isLoading} />
          Atualizar
        </button>
      </div>

      {erroCarga && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2.5 rounded-xl text-xs font-semibold">
          {erroCarga}
        </div>
      )}

      {/* GRID DE CARDS PRINCIPAIS */}
      <div className={`grid grid-cols-1 md:grid-cols-2 ${podeVerFinanceiro ? 'xl:grid-cols-4' : 'xl:grid-cols-2'} gap-5`}>

        {/* Card 1: Faturamento */}
        {podeVerFinanceiro && (
          <div
            onClick={() => navigate('/vendas')}
            className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow cursor-pointer relative overflow-hidden group border border-slate-100"
          >
            <div className="flex items-center gap-3 mb-5 relative z-10">
              <div className="w-10 h-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <SalesIcon />
              </div>
              <span className="text-slate-700 font-semibold text-[15px]">Faturamento</span>
            </div>

            <div className="text-2xl font-bold text-slate-800 mb-5 relative z-10">
              {isLoading ? '...' : formatarMoeda(kpis.vendasMes)}
            </div>

            <div className="flex items-center gap-2 relative z-10">
              <span className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] border ${
                pctVendas === null || pctVendas >= 0
                  ? 'bg-green-100/80 text-green-700 border-green-200/50'
                  : 'bg-red-100/80 text-red-700 border-red-200/50'
              }`}>
                {pctVendas !== null && pctVendas < 0 ? <TrendingDownIcon /> : <TrendingUpIcon />}
                {formatarVariacao(pctVendas)}
              </span>
            </div>
            <MiniChartDecoration />
          </div>
        )}

        {/* Card 2: Produção */}
        <div
          onClick={() => navigate('/producao')}
          className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow cursor-pointer relative overflow-hidden group border border-slate-100"
        >
          <div className="flex items-center gap-3 mb-5 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <OSIcon />
            </div>
            <span className="text-slate-700 font-semibold text-[15px]">O.S em Produção</span>
          </div>

          <div className="text-2xl font-bold text-slate-800 mb-5 relative z-10">
            {isLoading ? '...' : kpis.osPendentes}
          </div>

          <div className="flex items-center gap-2 relative z-10">
            <span className="text-slate-500 text-xs font-medium">Pendentes e em andamento</span>
          </div>
          <MiniChartDecoration />
        </div>

        {/* Card 3: Financeiro */}
        {podeVerFinanceiro && (
          <div
            onClick={() => navigate('/financeiro')}
            className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow cursor-pointer relative overflow-hidden group border border-slate-100"
          >
            <div className="flex items-center gap-3 mb-5 relative z-10">
              <div className="w-10 h-10 rounded-xl bg-[#1B9C85]/10 text-[#1B9C85] flex items-center justify-center">
                <FinanceIcon />
              </div>
              <span className="text-slate-700 font-semibold text-[15px]">Saldo Líquido Real</span>
            </div>

            <div className={`text-2xl font-bold mb-5 relative z-10 ${kpis.saldoMensal >= 0 ? 'text-slate-800' : 'text-[#E74C3C]'}`}>
              {isLoading ? '...' : formatarMoeda(kpis.saldoMensal)}
            </div>

            <div className="flex items-center gap-2 relative z-10">
              <span className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] border ${
                (pctSaldo === null ? kpis.saldoMensal >= 0 : pctSaldo >= 0)
                  ? 'bg-green-100/80 text-green-700 border-green-200/50'
                  : 'bg-red-100/80 text-red-700 border-red-200/50'
              }`}>
                {(pctSaldo === null ? kpis.saldoMensal < 0 : pctSaldo < 0) ? <TrendingDownIcon /> : <TrendingUpIcon />}
                {formatarVariacao(pctSaldo)}
              </span>
            </div>
            <MiniChartDecoration />
          </div>
        )}

        {/* Card 4: Estoque */}
        <div
          onClick={() => navigate('/estoque')}
          className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow cursor-pointer relative overflow-hidden group border border-slate-100"
        >
          <div className="flex items-center gap-3 mb-5 relative z-10">
            <div className="w-10 h-10 rounded-xl bg-[#E74C3C]/10 text-[#E74C3C] flex items-center justify-center">
              <StockIcon />
            </div>
            <span className="text-slate-700 font-semibold text-[15px]">Estoque Alerta</span>
          </div>

          <div className="text-2xl font-bold text-slate-800 mb-5 relative z-10">
            {isLoading ? '...' : kpis.alertasEstoque}
          </div>

          <div className="flex items-center gap-2 relative z-10">
            <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] border ${
              kpis.alertasEstoque > 0
                ? 'bg-red-100/80 text-red-700 border-red-200/50'
                : 'bg-green-100/80 text-green-700 border-green-200/50'
            }`}>
              {kpis.alertasEstoque > 0 ? <TrendingDownIcon /> : <TrendingUpIcon />}
              {kpis.alertasEstoque > 0 ? 'Atenção' : 'Tudo Ok'}
            </span>
            <span className="text-slate-400 text-[11px] font-medium">Itens abaixo do mínimo</span>
          </div>
          <MiniChartDecoration />
        </div>

      </div>

      {/* ÁREA INFERIOR */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">

        {/* Tabela */}
        {podeVerVendas && (
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <div className="flex justify-between items-center mb-5">
              <h3 className="font-bold text-lg text-slate-800">Vendas e Faturamentos Recentes</h3>
              <button type="button" onClick={() => navigate('/vendas')} className="text-[13px] font-bold text-[#0F4C81] hover:underline bg-[#0F4C81]/5 px-3 py-1.5 rounded-lg transition-colors">
                Ver todas
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-600">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="pb-3 font-semibold text-slate-400 uppercase tracking-wider text-[11px]">Cliente</th>
                    <th className="pb-3 font-semibold text-slate-400 uppercase tracking-wider text-[11px]">Serviço / Produto</th>
                    <th className="pb-3 font-semibold text-slate-400 uppercase tracking-wider text-[11px] text-right">Valor</th>
                    <th className="pb-3 font-semibold text-slate-400 uppercase tracking-wider text-[11px] text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoading ? (
                    <tr><td colSpan="4" className="py-6 text-center text-slate-400 text-sm">Carregando...</td></tr>
                  ) : ultimasVendas.length === 0 ? (
                    <tr><td colSpan="4" className="py-6 text-center text-slate-400 text-sm">Nenhuma movimentação recente registrada.</td></tr>
                  ) : (
                    ultimasVendas.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 font-bold text-slate-800 pr-4 text-[13px]">
                          <div>{v.cliente}</div>
                          <div className="text-[11px] font-semibold text-slate-500">{v.origem}</div>
                        </td>
                        <td className="py-3.5 text-slate-500 truncate max-w-[160px] pr-4 text-[13px]">
                          {v.servico}
                        </td>
                        <td className="py-3.5 text-right font-bold text-slate-800 pr-4 text-[13px]">
                          {formatarMoeda(v.valor_total)}
                        </td>
                        <td className="py-3.5 text-center">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${getStatusColor(v.status)}`}>
                            {v.status || 'Orçamento'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Atalhos com abertura de Modal */}
        <div className={`${podeVerVendas ? '' : 'lg:col-span-3'} bg-[#1B263B] rounded-2xl p-6 shadow-md text-white flex flex-col relative overflow-hidden`}>
          <div className="absolute top-0 right-0 w-48 h-48 bg-[#0F4C81] rounded-full mix-blend-multiply filter blur-3xl opacity-50 translate-x-1/4 -translate-y-1/4 pointer-events-none"></div>

          <h3 className="font-bold text-lg text-white mb-6 relative z-10">Ações Rápidas</h3>

          <div className="space-y-3 flex-1 relative z-10">
            {podeCriarVenda && (
              <button type="button" onClick={() => setIsModalVendaOpen(true)} className="w-full bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/10 p-4 rounded-xl flex items-center gap-4 transition-all group">
                <div className="w-10 h-10 rounded-lg bg-white/10 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                  <SalesIcon />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-sm">Nova Venda</div>
                  <div className="text-xs text-slate-300 font-medium">Criar pedido ou orçamento</div>
                </div>
              </button>
            )}

            {podeLancarCaixa && (
              <button type="button" onClick={() => setIsModalPagamentoOpen(true)} className="w-full bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/10 p-4 rounded-xl flex items-center gap-4 transition-all group">
                <div className="w-10 h-10 rounded-lg bg-white/10 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                  <FinanceIcon />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-sm">Lançamento de Caixa</div>
                  <div className="text-xs text-slate-300 font-medium">Registrar entrada ou despesa</div>
                </div>
              </button>
            )}

            {podeCriarOS && (
              <button type="button" onClick={() => setIsModalOSOpen(true)} className="w-full bg-white/10 hover:bg-white/20 backdrop-blur-sm border border-white/10 p-4 rounded-xl flex items-center gap-4 transition-all group">
                <div className="w-10 h-10 rounded-lg bg-white/10 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                  <OSIcon />
                </div>
                <div className="text-left">
                  <div className="font-semibold text-sm">Nova O.S</div>
                  <div className="text-xs text-slate-300 font-medium">Criar ordem de produção</div>
                </div>
              </button>
            )}
          </div>
        </div>

      </div>

      {/* Renderização dos Modais */}
      <ModalPedidoVenda
        isOpen={isModalVendaOpen}
        onClose={() => setIsModalVendaOpen(false)}
        onSuccess={() => fetchDashboardData({ silencioso: true })}
      />

      <ModalPagamento
        isOpen={isModalPagamentoOpen}
        onClose={() => setIsModalPagamentoOpen(false)}
        onSuccess={() => fetchDashboardData({ silencioso: true })}
      />

      <ModalNovaOS
        isOpen={isModalOSOpen}
        onClose={() => setIsModalOSOpen(false)}
        onSuccess={() => fetchDashboardData({ silencioso: true })}
      />
    </div>
  );
}