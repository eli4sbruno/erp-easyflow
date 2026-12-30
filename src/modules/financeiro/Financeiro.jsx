import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from "@/supabaseClient";
import ModalPagamento from "@/modules/financeiro/components/ModalPagamento";
import ModalEditarTransacao from "@/modules/financeiro/components/ModalEditarTransacao";
import ModalFechamentoCaixa from "@/modules/financeiro/components/ModalFechamentoCaixa";
import FiltroPeriodo from "@/components/common/FiltroPeriodo";
import Paginacao from "@/components/common/Paginacao";
import { toast, confirmarAcao } from '@/services/feedback';
import { buscarTodosRegistros, exportarParaCsv, dataLocalISO } from '@/services/exportUtils';
import { usePermissoes } from '@/contexts/PermissaoContext';

// --- Ícones ---
const PlusIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4"></path></svg>;
const SearchIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>;
const EditIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>;
const TrashIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>;
const CancelIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>;
const CheckCircleIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>;

const formatMoeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

const isCancelado = (status) => {
  const st = String(status || '').trim().toLowerCase();
  return st === 'cancelado' || st === 'cancelada' || st === 'estornado';
};

const isAtrasado = (t, hojeIso) => {
  if (!t || isCancelado(t.status)) return false;
  if (String(t.status || '').trim().toLowerCase() === 'pago') return false;
  const venc = t.data_vencimento ? String(t.data_vencimento).slice(0, 10) : '';
  return Boolean(venc && venc < hojeIso);
};

export default function Financeiro() {
  const { pode } = usePermissoes();
  const podeLancar = pode('financeiro.lancar');
  const podeEditar = pode('financeiro.editar');
  const podeExcluir = pode('financeiro.excluir');
  const podeDre = pode('financeiro.dre');
  const podeFechamento = pode('caixa.fechamento');

  const [transacoes, setTransacoes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('todos'); // "todos" | "receita" | "despesa"
  const [filtroStatus, setFiltroStatus] = useState('todos'); // "todos" | "Pago" | "Pendente" | "Atrasado" | "Cancelado"
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [mostrarDre, setMostrarDre] = useState(false);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [itensPorPagina, setItensPorPagina] = useState(25);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transacaoEmEdicao, setTransacaoEmEdicao] = useState(null);
  const [isFechamentoOpen, setIsFechamentoOpen] = useState(false);
  const syncTimeoutRef = useRef(null);
  const hojeIso = dataLocalISO();

  const fetchTransacoes = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setIsLoading(true);
    const { data, error } = await buscarTodosRegistros(() =>
      supabase
        .from('transacoes')
        .select('*')
        .order('data_vencimento', { ascending: false })
    );

    if (error) {
      console.error('Erro ao buscar transações:', error);
    } else {
      setTransacoes(data || []);
    }
    if (!silencioso) setIsLoading(false);
  }, []);

  const agendarSincronizacao = useCallback(() => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      fetchTransacoes({ silencioso: true });
    }, 250);
  }, [fetchTransacoes]);

  useEffect(() => {
    fetchTransacoes();
  }, [fetchTransacoes]);

  // --- SUPABASE REALTIME ---
  useEffect(() => {
    const channel = supabase
      .channel('financeiro-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transacoes' }, agendarSincronizacao)
      .subscribe();

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      supabase.removeChannel(channel);
    };
  }, [agendarSincronizacao]);

  const marcarComoPago = async (transacao) => {
    const hoje = dataLocalISO();
    setTransacoes((prev) =>
      prev.map((t) => (t.id === transacao.id ? { ...t, status: 'Pago', data_pagamento: hoje } : t))
    );

    const { error } = await supabase
      .from('transacoes')
      .update({ status: 'Pago', data_pagamento: hoje })
      .eq('id', transacao.id);

    if (error) {
      toast.error(`Erro ao confirmar pagamento: ${error.message}`);
      fetchTransacoes({ silencioso: true });
    } else {
      toast.success('Pagamento confirmado com sucesso!');
    }
  };

  const cancelarOuApagarTransacao = async (transacao) => {
    const temVenda = !!transacao.venda_id;
    const jaCancelado = isCancelado(transacao.status);

    if (temVenda && !jaCancelado) {
      const ok = await confirmarAcao({
        title: 'Cancelar lançamento vinculado',
        message: "Este lançamento está vinculado a uma venda. Deseja marcá-lo como 'Cancelado' preservando o histórico de auditoria?",
        confirmText: 'Sim, cancelar',
        variant: 'warning',
      });
      if (!ok) return;

      setTransacoes((prev) =>
        prev.map((t) => (t.id === transacao.id ? { ...t, status: 'Cancelado' } : t))
      );
      const { error } = await supabase
        .from('transacoes')
        .update({ status: 'Cancelado' })
        .eq('id', transacao.id);

      if (error) {
        toast.error(`Erro ao cancelar lançamento: ${error.message}`);
        fetchTransacoes({ silencioso: true });
      } else {
        toast.success('Lançamento marcado como cancelado.');
      }
      return;
    }

    const ok = await confirmarAcao({
      title: 'Excluir lançamento',
      message: 'Deseja realmente excluir este lançamento financeiro? Esta ação não pode ser desfeita.',
      confirmText: 'Excluir',
      variant: 'danger',
    });
    if (!ok) return;

    setTransacoes((prev) => prev.filter((t) => t.id !== transacao.id));
    const { error } = await supabase.from('transacoes').delete().eq('id', transacao.id);
    if (error) {
      toast.error(`Erro ao excluir: ${error.message}`);
      fetchTransacoes({ silencioso: true });
    } else {
      toast.success('Lançamento excluído.');
    }
  };

  const transacoesNoPeriodo = useMemo(() => {
    return transacoes.filter((t) => {
      const dt = t.data_vencimento ? String(t.data_vencimento).slice(0, 10) : '';
      if (dataInicio && (!dt || dt < dataInicio)) return false;
      if (dataFim && (!dt || dt > dataFim)) return false;
      return true;
    });
  }, [transacoes, dataInicio, dataFim]);

  const resumo = useMemo(() => {
    let receitasPagas = 0;
    let despesasPagas = 0;
    let receitasPendentes = 0;
    let despesasPendentes = 0;
    let qtdAtrasados = 0;
    let valorAtrasados = 0;
    const receitasPorCat = {};
    const despesasPorCat = {};

    for (const t of transacoesNoPeriodo) {
      if (isCancelado(t.status)) continue;

      const valor = Number(t.valor || 0);
      const isPago = String(t.status || '').trim().toLowerCase() === 'pago';
      const cat = t.categoria || 'Sem categoria';

      if (t.tipo === 'receita') {
        if (isPago) {
          receitasPagas += valor;
          receitasPorCat[cat] = (receitasPorCat[cat] || 0) + valor;
        } else {
          receitasPendentes += valor;
        }
      } else if (t.tipo === 'despesa') {
        if (isPago) {
          despesasPagas += valor;
          despesasPorCat[cat] = (despesasPorCat[cat] || 0) + valor;
        } else {
          despesasPendentes += valor;
        }
      }

      if (isAtrasado(t, hojeIso)) {
        qtdAtrasados += 1;
        valorAtrasados += valor;
      }
    }

    const saldoCaixa = receitasPagas - despesasPagas;
    const margemPct = receitasPagas > 0 ? (saldoCaixa / receitasPagas) * 100 : null;

    return {
      receitasPagas,
      despesasPagas,
      receitasPendentes,
      despesasPendentes,
      saldoCaixa,
      qtdAtrasados,
      valorAtrasados,
      margemPct,
      receitasPorCat: Object.entries(receitasPorCat).sort((a, b) => b[1] - a[1]),
      despesasPorCat: Object.entries(despesasPorCat).sort((a, b) => b[1] - a[1]),
    };
  }, [transacoesNoPeriodo, hojeIso]);

  const transacoesFiltradas = useMemo(() => {
    const termo = searchTerm.trim().toLowerCase();

    return transacoesNoPeriodo.filter((t) => {
      if (filtroTipo !== 'todos' && t.tipo !== filtroTipo) return false;
      if (filtroStatus !== 'todos') {
        const stNorm = String(t.status || 'Pendente').trim().toLowerCase();
        if (filtroStatus === 'Cancelado') {
          if (!isCancelado(t.status)) return false;
        } else if (filtroStatus === 'Pago') {
          if (stNorm !== 'pago') return false;
        } else if (filtroStatus === 'Atrasado') {
          if (!isAtrasado(t, hojeIso)) return false;
        } else if (filtroStatus === 'Pendente') {
          if (stNorm === 'pago' || isCancelado(t.status)) return false;
        }
      }

      if (!termo) return true;
      const cliente = (t.cliente || '').toLowerCase();
      const descricao = (t.descricao || '').toLowerCase();
      const categoria = (t.categoria || '').toLowerCase();
      const centroCusto = (t.centro_custo || '').toLowerCase();
      const formaPagamento = (t.forma_pagamento || '').toLowerCase();

      return (
        cliente.includes(termo) ||
        descricao.includes(termo) ||
        categoria.includes(termo) ||
        centroCusto.includes(termo) ||
        formaPagamento.includes(termo)
      );
    });
  }, [transacoesNoPeriodo, searchTerm, filtroTipo, filtroStatus, hojeIso]);

  const totalPaginas = Math.max(1, Math.ceil(transacoesFiltradas.length / itensPorPagina));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const transacoesPaginadas = transacoesFiltradas.slice(
    (paginaSegura - 1) * itensPorPagina,
    paginaSegura * itensPorPagina
  );

  const handleExportarCsv = () => {
    if (transacoesFiltradas.length === 0) {
      toast.warning('Não há lançamentos filtrados para exportar.');
      return;
    }
    exportarParaCsv({
      nomeArquivo: `financeiro-${dataLocalISO()}.csv`,
      cabecalhos: ['Vencimento', 'Pagamento', 'Tipo', 'Cliente/Fornecedor', 'Descrição', 'Categoria', 'Centro de Custo', 'Forma Pgto', 'Valor', 'Status'],
      linhas: transacoesFiltradas.map((t) => [
        t.data_vencimento ? new Date(`${String(t.data_vencimento).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '',
        t.data_pagamento ? new Date(`${String(t.data_pagamento).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '',
        t.tipo || '',
        t.cliente || '',
        t.descricao || '',
        t.categoria || '',
        t.centro_custo || '',
        t.forma_pagamento || '',
        Number(t.valor || 0).toFixed(2).replace('.', ','),
        isAtrasado(t, hojeIso) ? 'Atrasado' : (t.status || 'Pendente'),
      ]),
    });
    toast.success(`CSV exportado (${transacoesFiltradas.length} lançamentos).`);
  };

  return (
    <div className="space-y-6 animate-fade-in relative z-0 pb-32">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <p className="text-sm text-slate-500">Controle de receitas, despesas, pendências, DRE e fluxo de caixa.</p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {podeDre && (
            <button
              type="button"
              onClick={() => setMostrarDre((prev) => !prev)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border shadow-sm transition-colors ${
                mostrarDre
                  ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              {mostrarDre ? 'Ocultar DRE' : 'DRE Simplificado'}
            </button>
          )}
          {podeFechamento && (
            <button
              type="button"
              onClick={() => setIsFechamentoOpen(true)}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-[#0F4C81] border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-colors"
            >
              Fechamento de Caixa
            </button>
          )}
          <button
            type="button"
            onClick={handleExportarCsv}
            className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold shadow-sm transition-colors"
          >
            Exportar CSV
          </button>
          {podeLancar && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 flex items-center gap-2"
            >
              <PlusIcon /> Novo Lançamento
            </button>
          )}
        </div>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#1B9C85]">
          <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Entradas (Pagas)</h3>
          <div className="text-2xl font-bold text-[#1B9C85]">{formatMoeda(resumo.receitasPagas)}</div>
          <p className="text-xs text-slate-500 mt-1">
            A receber: <span className="font-semibold text-amber-600">{formatMoeda(resumo.receitasPendentes)}</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#E74C3C]">
          <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Saídas (Pagas)</h3>
          <div className="text-2xl font-bold text-[#E74C3C]">{formatMoeda(resumo.despesasPagas)}</div>
          <p className="text-xs text-slate-500 mt-1">
            A pagar: <span className="font-semibold text-amber-600">{formatMoeda(resumo.despesasPendentes)}</span>
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#0F4C81]">
          <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Saldo em Caixa</h3>
          <div className={`text-2xl font-bold ${resumo.saldoCaixa >= 0 ? 'text-[#0F4C81]' : 'text-[#E74C3C]'}`}>
            {formatMoeda(resumo.saldoCaixa)}
          </div>
          <p className="text-xs text-slate-500 mt-1">Realizado (entradas − saídas pagas)</p>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-amber-400">
          <h3 className="text-xs font-semibold text-slate-500 uppercase mb-1">Pendências em Aberto</h3>
          <div className="text-2xl font-bold text-slate-800">
            {formatMoeda(resumo.receitasPendentes + resumo.despesasPendentes)}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {resumo.qtdAtrasados > 0 ? (
              <span className="font-bold text-[#E74C3C]">
                {resumo.qtdAtrasados} vencido(s) ({formatMoeda(resumo.valorAtrasados)})
              </span>
            ) : (
              'Nenhum título vencido'
            )}
          </p>
        </div>
      </div>

      {/* Painel DRE Simplificado (Opcional / Toggle) */}
      {mostrarDre && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#0F4C81] uppercase tracking-wider">
                DRE Gerencial Simplificado (Regime de Caixa)
              </h3>
              <p className="text-xs text-slate-500">
                Consolidado dos lançamentos pagos no período selecionado
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Resultado Líquido: </span>
              <strong className={`text-base ${resumo.saldoCaixa >= 0 ? 'text-[#1B9C85]' : 'text-[#E74C3C]'}`}>
                {formatMoeda(resumo.saldoCaixa)}
              </strong>
              {resumo.margemPct !== null && (
                <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                  Margem {resumo.margemPct.toFixed(1)}%
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-emerald-50/40 rounded-lg border border-emerald-100 p-4">
              <div className="flex justify-between items-center text-xs font-bold text-emerald-800 uppercase mb-2">
                <span>(+) Receitas por Categoria</span>
                <span>{formatMoeda(resumo.receitasPagas)}</span>
              </div>
              {resumo.receitasPorCat.length === 0 ? (
                <p className="text-xs text-slate-500">Sem receitas pagas no período.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {resumo.receitasPorCat.map(([cat, val]) => (
                    <div key={cat} className="flex justify-between text-slate-700">
                      <span>{cat}</span>
                      <span className="font-semibold text-[#1B9C85]">{formatMoeda(val)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-red-50/40 rounded-lg border border-red-100 p-4">
              <div className="flex justify-between items-center text-xs font-bold text-red-800 uppercase mb-2">
                <span>(−) Despesas por Categoria</span>
                <span>{formatMoeda(resumo.despesasPagas)}</span>
              </div>
              {resumo.despesasPorCat.length === 0 ? (
                <p className="text-xs text-slate-500">Sem despesas pagas no período.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {resumo.despesasPorCat.map(([cat, val]) => (
                    <div key={cat} className="flex justify-between text-slate-700">
                      <span>{cat}</span>
                      <span className="font-semibold text-[#E74C3C]">{formatMoeda(val)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barra de Pesquisa e Filtros Rápidos */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 justify-between items-center">
          <div className="relative w-full lg:w-96">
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
              placeholder="Buscar cliente, descrição, categoria ou método..."
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:border-[#1B9C85] text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'receita', label: 'Receitas' },
                { id: 'despesa', label: 'Despesas' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFiltroTipo(item.id);
                    setPaginaAtual(1);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    filtroTipo === item.id
                      ? 'bg-white text-[#0F4C81] shadow-sm'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {[
                { id: 'todos', label: 'Qualquer Status' },
                { id: 'Pago', label: 'Pago' },
                { id: 'Pendente', label: 'Pendente' },
                { id: 'Atrasado', label: `Atrasados${resumo.qtdAtrasados > 0 ? ` (${resumo.qtdAtrasados})` : ''}` },
                { id: 'Cancelado', label: 'Cancelado' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFiltroStatus(item.id);
                    setPaginaAtual(1);
                  }}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    filtroStatus === item.id
                      ? item.id === 'Atrasado'
                        ? 'bg-white text-[#E74C3C] shadow-sm'
                        : 'bg-white text-[#1B9C85] shadow-sm'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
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

      {/* Tabela de Transações */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-slate-200">
              <tr>
                <th className="px-6 py-4">Vencimento</th>
                <th className="px-6 py-4">Tipo</th>
                <th className="px-6 py-4">Cliente / Fornecedor</th>
                <th className="px-6 py-4">Descrição</th>
                <th className="px-6 py-4">Categoria / C. Custo</th>
                <th className="px-6 py-4">Valor</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr><td colSpan="8" className="px-6 py-8 text-center text-slate-400">Carregando transações...</td></tr>
              ) : transacoesFiltradas.length === 0 ? (
                <tr><td colSpan="8" className="px-6 py-8 text-center text-slate-400">Nenhum registro financeiro encontrado.</td></tr>
              ) : (
                transacoesPaginadas.map((t) => {
                  const statusAtual = t.status || 'Pendente';
                  const isPago = String(statusAtual).trim().toLowerCase() === 'pago';
                  const cancelado = isCancelado(statusAtual);
                  const atrasado = isAtrasado(t, hojeIso);

                  const badgeStatus = cancelado
                    ? 'bg-slate-100 text-slate-600'
                    : atrasado
                      ? 'bg-red-100 text-red-700 border border-red-200'
                      : isPago
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-amber-100 text-amber-700';

                  return (
                    <tr key={t.id} className={`hover:bg-slate-50 transition-colors ${cancelado ? 'opacity-60' : atrasado ? 'bg-red-50/30' : ''}`}>
                      <td className={`px-6 py-4 text-xs ${atrasado ? 'font-bold text-[#E74C3C]' : ''}`}>
                        {t.data_vencimento ? new Date(`${String(t.data_vencimento).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '---'}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase ${t.tipo === 'receita' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                          {t.tipo}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-medium text-slate-800">{t.cliente || '---'}</td>
                      <td className="px-6 py-4 text-slate-600">
                        <div>{t.descricao || '---'}</div>
                        {t.forma_pagamento && (
                          <div className="text-xs text-slate-500">Forma: {t.forma_pagamento}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs">
                        <div className="font-semibold text-slate-600">{t.categoria || '---'}</div>
                        {t.centro_custo && (
                          <div className="text-xs text-slate-500">{t.centro_custo}</div>
                        )}
                      </td>
                      <td className={`px-6 py-4 font-bold ${cancelado ? 'line-through text-slate-400' : t.tipo === 'receita' ? 'text-[#1B9C85]' : 'text-[#E74C3C]'}`}>
                        {t.tipo === 'despesa' ? `- ${formatMoeda(t.valor)}` : formatMoeda(t.valor)}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase ${badgeStatus}`}>
                          {atrasado ? 'Atrasado' : statusAtual}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          {!isPago && !cancelado && podeLancar && (
                            <button
                              type="button"
                              onClick={() => marcarComoPago(t)}
                              aria-label="Marcar como Pago"
                              className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors p-1.5 rounded-lg"
                              title="Marcar como Pago"
                            >
                              <CheckCircleIcon />
                            </button>
                          )}
                          {podeEditar && (
                            <button
                              type="button"
                              onClick={() => setTransacaoEmEdicao(t)}
                              aria-label="Editar lançamento"
                              className="text-slate-500 hover:text-[#0F4C81] hover:bg-blue-50 transition-colors p-1.5 rounded-lg"
                              title="Editar lançamento"
                            >
                              <EditIcon />
                            </button>
                          )}
                          {t.venda_id && !cancelado ? (
                            podeEditar && (
                              <button
                                type="button"
                                onClick={() => cancelarOuApagarTransacao(t)}
                                aria-label="Cancelar lançamento"
                                className="text-amber-600 hover:text-amber-800 hover:bg-amber-50 transition-colors p-1.5 rounded-lg"
                                title="Cancelar lançamento (preserva histórico)"
                              >
                                <CancelIcon />
                              </button>
                            )
                          ) : (
                            podeExcluir && (
                              <button
                                type="button"
                                onClick={() => cancelarOuApagarTransacao(t)}
                                aria-label="Excluir lançamento"
                                className="text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors p-1.5 rounded-lg"
                                title="Excluir lançamento"
                              >
                                <TrashIcon />
                              </button>
                            )
                          )}
                        </div>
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
          totalItens={transacoesFiltradas.length}
          itensPorPagina={itensPorPagina}
          onMudarPagina={setPaginaAtual}
          onMudarItensPorPagina={setItensPorPagina}
        />
      </div>

      {/* Modal de Pagamento / Lançamento */}
      {isModalOpen && (
        <ModalPagamento
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => {
            setIsModalOpen(false);
            fetchTransacoes({ silencioso: true });
          }}
        />
      )}

      {/* Modal de Edição de Lançamento */}
      <ModalEditarTransacao
        isOpen={Boolean(transacaoEmEdicao)}
        transacao={transacaoEmEdicao}
        onClose={() => setTransacaoEmEdicao(null)}
        onSuccess={() => fetchTransacoes({ silencioso: true })}
      />

      {/* Modal de Fechamento de Caixa */}
      <ModalFechamentoCaixa
        isOpen={isFechamentoOpen}
        onClose={() => setIsFechamentoOpen(false)}
        onMovimentoRegistrado={() => fetchTransacoes({ silencioso: true })}
      />
    </div>
  );
}