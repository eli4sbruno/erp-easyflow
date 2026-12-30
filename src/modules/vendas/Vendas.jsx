import React, { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/supabaseClient";
import ModalPedidoVenda from "@/modules/vendas/components/ModalPedidoVenda";
import ImprimirOrcamento from "@/modules/vendas/components/ImprimirOrcamento";
import FiltroPeriodo from "@/components/common/FiltroPeriodo";
import Paginacao from "@/components/common/Paginacao";
import { cancelarOrdensVinculadasVenda } from "@/modules/vendas/utils/cancelamentoVendaOS";
import { toast, confirmarAcao } from "@/services/feedback";
import { buscarTodosRegistros, exportarParaCsv, dataLocalISO } from "@/services/exportUtils";
import { usePermissoes } from "@/contexts/PermissaoContext";

// Ícones
const SearchIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>;
const FilterIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"></path></svg>;
const EditIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>;
const MenuIcon = () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 12c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"></path></svg>;
const PrintIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>;
const TrashIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>;

const formatarRefVenda = (pedido) => {
  if (pedido?.numero_pedido != null) {
    return `#${String(pedido.numero_pedido).padStart(6, '0')}`;
  }
  if (!pedido?.id) return '---';
  const limpo = String(pedido.id).replace(/-/g, '');
  return `#${limpo.slice(0, 8).toUpperCase()}`;
};

const parseValorNumerico = (valor) => {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : 0;
  }
  if (typeof valor === 'string') {
    const limpo = valor.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
    if (!limpo) return 0;
    if (limpo.includes(',')) {
      const num = Number(limpo.replace(/\./g, '').replace(',', '.'));
      return Number.isFinite(num) ? num : 0;
    }
    if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
      const num = Number(limpo.replace(/\./g, ''));
      return Number.isFinite(num) ? num : 0;
    }
    const num = Number(limpo);
    return Number.isFinite(num) ? num : 0;
  }
  return 0;
};

const isCategoriaServico = (cat) => {
  const norm = String(cat || '').trim().toLowerCase();
  return norm === 'serviço' || norm === 'servico';
};

const normalizarStatus = (status) =>
  (status || '').toString().trim().toLowerCase();

const isStatusCancelado = (status) => {
  const st = normalizarStatus(status);
  return st === 'cancelada' || st === 'cancelado';
};

const isStatusEfetivado = (status) => {
  const st = normalizarStatus(status);
  return st === 'entregue' || st === 'concluído' || st === 'concluido';
};

const isStatusEmProducao = (status) => {
  const st = normalizarStatus(status);
  return st === 'em produção' || st === 'em producao' || st === 'em andamento' || st === 'aguardando aprovação' || st === 'aguardando aprovacao' || st === 'pronto';
};

const obterStatusEfetivo = (pedido) => pedido?.status || 'Orçamento';

const getStatusBadgeClasses = (statusEfetivo) => {
  if (normalizarStatus(statusEfetivo) === 'orçamento' || normalizarStatus(statusEfetivo) === 'orcamento') {
    return 'bg-slate-100 text-slate-600 border-slate-200';
  }
  if (isStatusEmProducao(statusEfetivo)) {
    return 'bg-indigo-100 text-indigo-700 border-indigo-200';
  }
  if (isStatusEfetivado(statusEfetivo)) return 'bg-green-100 text-green-700 border-green-200';
  return 'bg-red-100 text-red-700 border-red-200';
};

export default function Vendas() {
  const { pode } = usePermissoes();
  const podeCriarEditar = pode('vendas.criar_editar');
  const podeCancelar = pode('vendas.cancelar');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pedidoSelecionado, setPedidoSelecionado] = useState(null);
  const [pedidoParaImprimir, setPedidoParaImprimir] = useState(null);
  const [menuAbertoId, setMenuAbertoId] = useState(null);

  const [pedidos, setPedidos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todos'); // 'todos' | 'Orçamento' | 'Em Produção' | 'Entregue'
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [itensPorPagina, setItensPorPagina] = useState(25);
  const syncTimeoutRef = useRef(null);

  const fetchPedidos = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setIsLoading(true);
    try {
      const [{ data, error }, { data: osData, error: erroOs }] = await Promise.all([
        buscarTodosRegistros(() =>
          supabase
            .from('vendas')
            .select('*, clientes(nome_razao, telefone)')
            .order('created_at', { ascending: false })
        ),
        buscarTodosRegistros(() =>
          supabase
            .from('producao')
            .select('venda_id, status')
            .not('venda_id', 'is', null)
        ),
      ]);

      if (error) {
        console.error('Erro ao buscar pedidos:', error);
      } else {
        if (erroOs) {
          console.error('Erro ao buscar vínculos de O.S:', erroOs);
        }
        const vendasComOs = new Set(
          (osData || [])
            .filter((row) => normalizarStatus(row.status) !== 'cancelada')
            .map((row) => String(row.venda_id))
        );
        const enriquecidos = (data || [])
          .filter((pedido) => !isStatusCancelado(pedido.status))
          .map((pedido) => ({
            ...pedido,
            tem_os: vendasComOs.has(String(pedido.id)),
          }));
        setPedidos(enriquecidos);
      }
    } catch (err) {
      console.error('Erro inesperado ao carregar pedidos:', err);
    } finally {
      if (!silencioso) setIsLoading(false);
    }
  }, []);

  const agendarSincronizacao = useCallback(() => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      fetchPedidos({ silencioso: true });
    }, 250);
  }, [fetchPedidos]);

  useEffect(() => {
    fetchPedidos();
  }, [fetchPedidos]);

  // --- SUPABASE REALTIME ---
  useEffect(() => {
    const channel = supabase
      .channel('vendas-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendas' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'itens_venda' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'estoque_ledger' }, agendarSincronizacao)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'producao' }, agendarSincronizacao)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'clientes' }, agendarSincronizacao)
      .subscribe();

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      supabase.removeChannel(channel);
    };
  }, [agendarSincronizacao]);

  useEffect(() => {
    const handleClickFora = () => setMenuAbertoId(null);
    window.addEventListener('click', handleClickFora);
    return () => window.removeEventListener('click', handleClickFora);
  }, []);

  const formatMoeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

  const estornarItensVendaNoLedger = async (vendaId, motivoTexto) => {
    const { data: itens, error: erroItens } = await supabase
      .from('itens_venda')
      .select('id, produto_id, quantidade, produtos(categoria)')
      .eq('venda_id', vendaId);

    if (erroItens) {
      throw new Error(`Erro ao consultar itens da venda: ${erroItens.message}`);
    }

    if (!itens || itens.length === 0) return;

    for (const item of itens) {
      if (!item.produto_id) continue;
      if (isCategoriaServico(item.produtos?.categoria)) continue;
      const qtd = Number(item.quantidade || 0);
      if (qtd <= 0) continue;

      const { error: erroLedger } = await supabase.rpc('registrar_evento_estoque', {
        p_produto_id: item.produto_id,
        p_delta: Math.abs(qtd),
        p_origem_tipo: 'ESTORNO_VENDA',
        p_origem_id: String(vendaId),
        p_deposito_id: null,
        p_idempotency_key: `venda:${vendaId}:item:${item.id}:estorno_cancelamento`,
        p_observacao: motivoTexto || `Estorno por cancelamento da venda #${vendaId}`,
      });

      if (erroLedger && !String(erroLedger.message || '').toLowerCase().includes('duplicate')) {
        throw new Error(erroLedger.message);
      }
    }
  };

  // --- PASSO 4/4: CANCELAMENTO/ESTORNO FINANCEIRO VINCULADO ---
  const cancelarFinanceiroVenda = async (vendaId) => {
    const { data: lancamentos, error: erroBusca } = await supabase
      .from('transacoes')
      .select('id, status')
      .eq('venda_id', vendaId);

    if (erroBusca) {
      throw new Error(`Erro ao buscar lançamentos financeiros: ${erroBusca.message}`);
    }

    const ativos = (lancamentos || []).filter((t) => {
      const st = String(t.status || '').toLowerCase();
      return st !== 'cancelado' && st !== 'cancelada' && st !== 'estornado';
    });

    if (ativos.length === 0) return;

    const ids = ativos.map((t) => t.id);
    const { error: erroUpdate } = await supabase
      .from('transacoes')
      .update({ status: 'Cancelado' })
      .in('id', ids);

    if (erroUpdate) {
      throw new Error(`Erro ao cancelar lançamentos financeiros: ${erroUpdate.message}`);
    }
  };

  const apagarPedido = async (id) => {
    const pedidoAtual = pedidos.find((p) => p.id === id);

    const confirmacao = await confirmarAcao({
      title: 'Cancelar venda',
      message:
        "Deseja realmente CANCELAR esta venda?\n\n" +
        "• O status da venda será alterado para 'Cancelada'.\n" +
        "• Itens baixados no estoque serão estornados no Ledger.\n" +
        (pedidoAtual?.tem_os ? "• As O.S. vinculadas em Produção também serão marcadas como 'Cancelada' (com estorno de materiais)." : ""),
      confirmText: 'Sim, cancelar venda',
      variant: 'danger',
    });

    if (!confirmacao) return;

    const cancelarFin = await confirmarAcao({
      title: 'Cancelar lançamentos financeiros?',
      message:
        "Deseja também CANCELAR os lançamentos financeiros vinculados a esta venda?\n\n" +
        "• Confirmar: marca as transações desta venda como 'Cancelado' (mantendo o histórico de auditoria).\n" +
        "• Manter: deixa as transações financeiras para ajuste manual.",
      confirmText: 'Cancelar lançamentos',
      cancelText: 'Manter no financeiro',
      variant: 'warning',
    });

    setPedidos((prev) => prev.filter((p) => p.id !== id));

    try {
      // Consulta status atual no banco para evitar estado local obsoleto
      const { data: vendaBanco, error: erroBuscaVenda } = await supabase
        .from('vendas')
        .select('id, status')
        .eq('id', id)
        .single();

      if (erroBuscaVenda) {
        throw new Error(`Erro ao consultar venda: ${erroBuscaVenda.message}`);
      }

      const statusBanco = vendaBanco?.status || pedidoAtual?.status;
      if (isStatusCancelado(statusBanco)) {
        fetchPedidos({ silencioso: true });
        return;
      }

      if (isStatusEfetivado(statusBanco)) {
        await estornarItensVendaNoLedger(id, `Estorno por cancelamento da venda #${id}`);
      }

      await cancelarOrdensVinculadasVenda(id);

      if (cancelarFin) {
        await cancelarFinanceiroVenda(id);
      }

      const { error } = await supabase.from('vendas').update({ status: 'Cancelada' }).eq('id', id);

      if (error) {
        toast.error(`Erro ao cancelar venda: ${error.message}`);
        fetchPedidos({ silencioso: true });
      } else {
        toast.success('Venda cancelada com sucesso.');
      }
    } catch (err) {
      console.error("Erro ao cancelar venda e vínculos:", err);
      toast.error(`Erro durante o cancelamento: ${err.message}`);
      fetchPedidos({ silencioso: true });
    }
  };

  const abrirNovoPedido = () => {
    setPedidoSelecionado(null);
    setIsModalOpen(true);
  };

  const abrirEdicaoPedido = (pedido) => {
    setPedidoSelecionado(pedido);
    setIsModalOpen(true);
  };

  const handlePedidoSalvo = () => {
    fetchPedidos({ silencioso: true });
  };

  const toggleMenu = (e, id) => {
    e.stopPropagation();
    setMenuAbertoId(menuAbertoId === id ? null : id);
  };

  const pedidosNoPeriodo = pedidos.filter((p) => {
    const dataPedido = p.data
      ? String(p.data).slice(0, 10)
      : p.created_at
        ? dataLocalISO(new Date(p.created_at))
        : '';
    if (dataInicio && (!dataPedido || dataPedido < dataInicio)) return false;
    if (dataFim && (!dataPedido || dataPedido > dataFim)) return false;
    return true;
  });

  const pedidosFiltrados = pedidosNoPeriodo.filter((p) => {
    const stEfetivo = obterStatusEfetivo(p);
    if (filtroStatus === 'Orçamento' && normalizarStatus(stEfetivo) !== 'orçamento' && normalizarStatus(stEfetivo) !== 'orcamento') {
      return false;
    }
    if (filtroStatus === 'Em Produção' && !isStatusEmProducao(stEfetivo)) {
      return false;
    }
    if (filtroStatus === 'Entregue' && !isStatusEfetivado(stEfetivo)) {
      return false;
    }

    const termo = searchTerm.toLowerCase();
    if (!termo) return true;
    const termoLimpo = termo.replace(/^#/, '');
    const nomeCliente = (p.clientes?.nome_razao || p.cliente || '').toLowerCase();
    const descServico = (p.servico || p.descricao || '').toLowerCase();
    const idStr = (p.id || '').toString().toLowerCase();
    const idCurto = idStr.replace(/-/g, '').slice(0, 8);
    const numSeq = p.numero_pedido != null ? String(p.numero_pedido).padStart(6, '0') : '';

    return idStr.includes(termo) ||
           idCurto.includes(termoLimpo) ||
           (numSeq && numSeq.includes(termoLimpo)) ||
           nomeCliente.includes(termo) ||
           descServico.includes(termo);
  });

  const totalPaginas = Math.max(1, Math.ceil(pedidosFiltrados.length / itensPorPagina));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const pedidosPaginados = pedidosFiltrados.slice(
    (paginaSegura - 1) * itensPorPagina,
    paginaSegura * itensPorPagina
  );

  const totalEmProducao = pedidosNoPeriodo.filter((p) => isStatusEmProducao(obterStatusEfetivo(p))).length;

  const totalOrcamentosAbertos = pedidosNoPeriodo
    .filter(p => obterStatusEfetivo(p) === 'Orçamento')
    .reduce((acc, curr) => acc + parseValorNumerico(curr.valor_total ?? curr.valor), 0);

  const totalVendasConcluidas = pedidosNoPeriodo
    .filter(p => isStatusEfetivado(obterStatusEfetivo(p)))
    .reduce((acc, curr) => acc + parseValorNumerico(curr.valor_total ?? curr.valor), 0);

  const handleExportarCsv = () => {
    if (pedidosFiltrados.length === 0) {
      toast.warning('Não há pedidos filtrados para exportar.');
      return;
    }
    exportarParaCsv({
      nomeArquivo: `vendas-${dataLocalISO()}.csv`,
      cabecalhos: ['Ref', 'Data', 'Cliente', 'Resumo dos Itens', 'Desconto', 'Valor Total', 'Condição', 'Status'],
      linhas: pedidosFiltrados.map((p) => [
        formatarRefVenda(p),
        p.data ? new Date(`${String(p.data).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '',
        p.clientes?.nome_razao || p.cliente || 'Sem Nome',
        p.servico || p.descricao || '',
        Number(p.desconto || 0).toFixed(2).replace('.', ','),
        parseValorNumerico(p.valor_total ?? p.valor).toFixed(2).replace('.', ','),
        p.condicao_pagamento || '',
        obterStatusEfetivo(p),
      ]),
    });
    toast.success(`CSV exportado (${pedidosFiltrados.length} registros).`);
  };

  return (
    <>
      <div className="space-y-6 animate-fade-in relative z-0 pb-32">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <p className="text-sm text-slate-500">Acompanhamento de orçamentos, pedidos e clientes.</p>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportarCsv}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              Exportar CSV
            </button>
            {podeCriarEditar && (
              <button
                type="button"
                onClick={abrirNovoPedido}
                className="px-4 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4"></path>
                </svg>
                Novo Pedido
              </button>
            )}
          </div>
        </div>

        {/* Dashboard de Resumo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-indigo-500">
            <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Em Produção</h3>
            <div className="text-2xl font-bold text-slate-800">{totalEmProducao}</div>
          </div>
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#0F4C81]">
            <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Orçamentos Abertos</h3>
            <div className="text-2xl font-bold text-slate-800">
              {formatMoeda(totalOrcamentosAbertos)}
            </div>
          </div>
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#1B9C85]">
            <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Vendas Concluídas</h3>
            <div className="text-2xl font-bold text-slate-800">
              {formatMoeda(totalVendasConcluidas)}
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 justify-between items-center">
            <div className="relative w-full md:w-96">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <SearchIcon />
              </div>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPaginaAtual(1);
                }}
                placeholder="Buscar por cliente, ref/pedido ou serviço..."
                className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:border-[#1B9C85] focus:ring-[#1B9C85] text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg w-full md:w-auto">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'Orçamento', label: 'Orçamentos' },
                { id: 'Em Produção', label: 'Em Produção' },
                { id: 'Entregue', label: 'Entregues' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFiltroStatus(item.id);
                    setPaginaAtual(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    filtroStatus === item.id
                      ? 'bg-white text-[#0F4C81] shadow-sm'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <FiltroPeriodo
              dataInicio={dataInicio}
              dataFim={dataFim}
              onChange={({ inicio, fim }) => {
                setDataInicio(inicio);
                setDataFim(fim);
                setPaginaAtual(1);
              }}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-visible">
          <div className="overflow-x-auto overflow-y-visible">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4">Ref</th>
                  <th className="px-6 py-4">Data</th>
                  <th className="px-6 py-4">Cliente</th>
                  <th className="px-6 py-4">Resumo dos Itens</th>
                  <th className="px-6 py-4">Valor</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center w-24">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr><td colSpan="7" className="px-6 py-8 text-center text-slate-500">Carregando pedidos...</td></tr>
                ) : pedidosFiltrados.length === 0 ? (
                  <tr><td colSpan="7" className="px-6 py-8 text-center text-slate-400">Nenhum pedido encontrado.</td></tr>
                ) : (
                  pedidosPaginados.map((pedido, i) => {
                    const statusEfetivo = obterStatusEfetivo(pedido);

                    return (
                      <tr key={pedido.id || i} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-semibold text-[#0F4C81]">
                          <button
                            type="button"
                            onClick={() => abrirEdicaoPedido(pedido)}
                            title={`ID completo: ${pedido.id}`}
                            className="hover:underline font-mono text-xs tracking-wide cursor-pointer"
                          >
                            {formatarRefVenda(pedido)}
                          </button>
                        </td>
                        <td className="px-6 py-4 text-xs">
                          {pedido.data ? new Date(`${String(pedido.data).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '---'}
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-800">
                          {pedido.clientes?.nome_razao || pedido.cliente || 'Sem Nome'}
                        </td>
                        <td className="px-6 py-4 text-slate-500 truncate max-w-[180px]" title={pedido.servico}>
                          {pedido.servico || pedido.descricao || '---'}
                        </td>
                        <td className="px-6 py-4 font-semibold text-slate-700">
                          {formatMoeda(parseValorNumerico(pedido.valor_total ?? pedido.valor))}
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-md text-[10px] uppercase tracking-wider font-bold border ${getStatusBadgeClasses(statusEfetivo)}`}
                          >
                            {statusEfetivo}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-center relative">
                          <button
                            type="button"
                            onClick={(e) => toggleMenu(e, pedido.id)}
                            className={`p-2 rounded-lg transition-colors ${menuAbertoId === pedido.id ? 'bg-slate-200 text-[#0F4C81]' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'}`}
                          >
                            <MenuIcon />
                          </button>

                          {menuAbertoId === pedido.id && (
                            <div className="absolute right-14 top-1/2 -translate-y-1/2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-1.5 z-50 animate-fade-in origin-right">
                              {podeCriarEditar && (
                                <button
                                  type="button"
                                  onClick={() => { abrirEdicaoPedido(pedido); setMenuAbertoId(null); }}
                                  className="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-[#0F4C81] flex items-center gap-3 transition-colors"
                                >
                                  <EditIcon /> Visualizar / Editar
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => { setPedidoParaImprimir(pedido); setMenuAbertoId(null); }}
                                className="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-[#1B9C85] flex items-center gap-3 transition-colors"
                              >
                                <PrintIcon /> Orçamento / PDF
                              </button>

                              {podeCancelar && (
                                <>
                                  <div className="h-px bg-slate-100 my-1 mx-3"></div>
                                  <button
                                    type="button"
                                    onClick={() => { apagarPedido(pedido.id); setMenuAbertoId(null); }}
                                    className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 flex items-center gap-3 transition-colors font-medium"
                                  >
                                    <TrashIcon /> Cancelar Venda
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Paginacao
            paginaAtual={paginaSegura}
            totalItens={pedidosFiltrados.length}
            itensPorPagina={itensPorPagina}
            onMudarPagina={setPaginaAtual}
            onMudarItensPorPagina={setItensPorPagina}
          />
        </div>
      </div>

      <ModalPedidoVenda
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setPedidoSelecionado(null);
        }}
        onSuccess={handlePedidoSalvo}
        pedidoSelecionado={pedidoSelecionado}
      />

      {pedidoParaImprimir && (
        <ImprimirOrcamento
          pedido={pedidoParaImprimir}
          onClose={() => setPedidoParaImprimir(null)}
        />
      )}
    </>
  );
}