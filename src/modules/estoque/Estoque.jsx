import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { supabase } from "@/supabaseClient";
import ModalNovoItemEstoque from "./components/ModalNovoItemEstoque";
import ModalMovimentacaoEstoque from "./components/ModalMovimentacaoEstoque";
import ModalHistoricoProduto from "./components/ModalHistoricoProduto";
import { ReposicaoTab } from "./components/ReposicaoTab";
import GraficosEstoque from "./components/GraficosEstoque";
import { HistoricoMovimentacoesTab } from "./components/HistoricoMovimentacoesTab";
import Paginacao from "@/components/common/Paginacao";
import { toast, confirmarAcao } from "@/services/feedback";
import { buscarTodosRegistros } from "@/services/exportUtils";
import { usePermissoes } from "@/contexts/PermissaoContext";

// Ícones
const MenuIcon = () => (
  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
    <path d="M12 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 12c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"></path>
  </svg>
);
const EditIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
  </svg>
);
const HistoryIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path>
  </svg>
);
const MoveIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path>
  </svg>
);
const TrashIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
  </svg>
);
const SearchIcon = () => (
  <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
  </svg>
);

const formatMoeda = (v) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

const formatQtd = (v) =>
  Number(Number(v || 0).toFixed(3)).toLocaleString("pt-BR");

const ORIGENS_PERDA_NEGATIVA = new Set([
  "PERDA_AVARIA",
  "AJUSTE_NEGATIVO",
  "INVENTARIO",
]);

const isCategoriaServico = (cat) => {
  const norm = String(cat || "").trim().toLowerCase();
  return norm === "serviço" || norm === "servico";
};

export default function Estoque() {
  const { pode } = usePermissoes();
  const podeMovimentar = pode("estoque.movimentar");
  const podeGerenciar = pode("estoque.gerenciar");

  const [abaAtiva, setAbaAtiva] = useState("itens"); // "itens" | "reposicao" | "movimentacoes" | "graficos"
  const [filtroStatus, setFiltroStatus] = useState("ativos"); // "ativos" | "inativos" | "todos"
  const [paginaAtual, setPaginaAtual] = useState(1);
  const [itensPorPagina, setItensPorPagina] = useState(25);
  const [busca, setBusca] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [isNovoItemOpen, setIsNovoItemOpen] = useState(false);
  const [isMovimentacaoOpen, setIsMovimentacaoOpen] = useState(false);
  const [isHistoricoOpen, setIsHistoricoOpen] = useState(false);
  const [produtoSelecionado, setProdutoSelecionado] = useState(null);

  const [menuAbertoId, setMenuAbertoId] = useState(null);
  const [inativandoId, setInativandoId] = useState(null);

  const [itens, setItens] = useState([]);
  const [resumoMes, setResumoMes] = useState({
    entradas: 0,
    saidas: 0,
    valorPerdasAjustes: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [erroCarga, setErroCarga] = useState("");
  const syncTimeoutRef = useRef(null);

  const carregarIndicadoresMes = useCallback(async (listaProdutos = []) => {
    const agora = new Date();
    const inicioMesIso = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();

    const { data: ledgerMes, error } = await supabase
      .from("estoque_ledger")
      .select("produto_id, delta, origem_tipo, custo_total, custo_unitario")
      .gte("created_at", inicioMesIso)
      .limit(5000);

    if (error) {
      console.error("Erro ao carregar indicadores do mês:", error);
      return;
    }

    const custoPorProduto = new Map(
      (listaProdutos || []).map((p) => [String(p.id), Number(p.custo_medio || 0)])
    );

    let entradas = 0;
    let saidas = 0;
    let valorPerdasAjustes = 0;

    for (const ev of ledgerMes || []) {
      const delta = Number(ev.delta || 0);
      if (delta > 0) entradas += delta;
      if (delta < 0) saidas += Math.abs(delta);

      if (delta < 0 && ORIGENS_PERDA_NEGATIVA.has(ev.origem_tipo)) {
        const custoUnit =
          Number(ev.custo_unitario) > 0
            ? Number(ev.custo_unitario)
            : custoPorProduto.get(String(ev.produto_id)) || 0;
        const impacto =
          Number(ev.custo_total) > 0
            ? Number(ev.custo_total)
            : Math.abs(delta) * custoUnit;
        valorPerdasAjustes += impacto;
      }
    }

    setResumoMes({ entradas, saidas, valorPerdasAjustes });
  }, []);

  const fetchProdutos = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!silencioso) setIsLoading(true);
      try {
        const { data, error } = await buscarTodosRegistros(() =>
          supabase
            .from("produtos")
            .select("*")
            .order("nome", { ascending: true })
        );

        if (error) {
          console.error("Erro ao buscar produtos:", error);
          setErroCarga("Não foi possível carregar os itens de estoque.");
        } else {
          setErroCarga("");
          const lista = data || [];
          setItens(lista);
          await carregarIndicadoresMes(lista);
        }
      } catch (err) {
        console.error("Erro de conexão ao carregar estoque:", err);
        setErroCarga("Erro de conexão ao carregar os itens de estoque.");
      } finally {
        if (!silencioso) setIsLoading(false);
        setRefreshKey((prev) => prev + 1);
      }
    },
    [carregarIndicadoresMes]
  );

  const agendarSincronizacao = useCallback(() => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      fetchProdutos({ silencioso: true });
    }, 250);
  }, [fetchProdutos]);

  useEffect(() => {
    fetchProdutos();
  }, [fetchProdutos]);

  useEffect(() => {
    const channel = supabase
      .channel("estoque-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "produtos" },
        (payload) => {
          if (payload.eventType === "UPDATE" && payload.new) {
            const atualizado = payload.new;
            setItens((prev) => {
              const existe = prev.some((item) => item.id === atualizado.id);
              return !existe
                ? [...prev, atualizado].sort((a, b) =>
                    (a.nome || "").localeCompare(b.nome || "")
                  )
                : prev.map((item) =>
                    item.id === atualizado.id ? { ...item, ...atualizado } : item
                  );
            });
            agendarSincronizacao();
          } else {
            agendarSincronizacao();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "movimentacoes_estoque" },
        agendarSincronizacao
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "estoque_ledger" },
        agendarSincronizacao
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "estoque_saldos" },
        agendarSincronizacao
      )
      .subscribe();

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      supabase.removeChannel(channel);
    };
  }, [agendarSincronizacao, carregarIndicadoresMes]);

  useEffect(() => {
    const handleClickFora = () => setMenuAbertoId(null);
    window.addEventListener("click", handleClickFora);
    return () => window.removeEventListener("click", handleClickFora);
  }, []);

  const abrirMovimentacao = (produto) => {
    setProdutoSelecionado(produto);
    setIsMovimentacaoOpen(true);
  };

  const abrirEdicao = (produto) => {
    setProdutoSelecionado(produto);
    setIsNovoItemOpen(true);
  };

  const abrirCriacao = () => {
    setProdutoSelecionado(null);
    setIsNovoItemOpen(true);
  };

  const abrirHistorico = (produto) => {
    setProdutoSelecionado(produto);
    setIsHistoricoOpen(true);
  };

  const inativarProduto = async (produto) => {
    if (inativandoId) return;
    const confirmacao = await confirmarAcao({
      title: 'Inativar item do estoque',
      message: `Tem certeza que deseja inativar o item "${produto.nome}" do sistema?\nO estoque será zerado no ledger e ele não aparecerá mais em novas vendas.`,
      confirmText: 'Sim, inativar',
      variant: 'danger',
    });
    if (!confirmacao) return;

    setInativandoId(produto.id);

    try {
      const { data: prodAtual } = await supabase
        .from("produtos")
        .select("quantidade_atual")
        .eq("id", produto.id)
        .single();

      const saldoAtual = Number(prodAtual?.quantidade_atual ?? produto.quantidade_atual ?? 0);

      if (saldoAtual !== 0 && !isCategoriaServico(produto.categoria)) {
        const { error: ledgerError } = await supabase.rpc("registrar_evento_estoque", {
          p_produto_id: produto.id,
          p_delta: -saldoAtual,
          p_origem_tipo: "INATIVACAO",
          p_origem_id: null,
          p_deposito_id: null,
          p_idempotency_key: `inativacao:${produto.id}:${Date.now()}`,
          p_observacao: "Zeramento de estoque (Item Inativado)",
        });

        if (ledgerError) {
          console.error("Erro ao registrar baixa de estoque:", ledgerError);
          toast.error(`Erro ao dar baixa no estoque do item: ${ledgerError.message}`);
          return;
        }
      }

      const { error: updateError } = await supabase
        .from("produtos")
        .update({ ativo: false })
        .eq("id", produto.id);

      if (updateError) {
        console.error("Erro ao inativar item:", updateError);
        toast.error(`Erro ao inativar o item: ${updateError.message}`);
        return;
      }

      toast.success(`Item "${produto.nome}" inativado com sucesso.`);
      await fetchProdutos({ silencioso: true });
    } catch (err) {
      console.error("Erro inesperado ao inativar item:", err);
      toast.error("Erro inesperado ao inativar o item.");
    } finally {
      setInativandoId(null);
      setMenuAbertoId(null);
    }
  };

  const toggleMenu = (e, id) => {
    e.stopPropagation();
    setMenuAbertoId(menuAbertoId === id ? null : id);
  };

  const itensAtivos = useMemo(
    () => itens.filter((item) => item.ativo !== false),
    [itens]
  );

  const totalInativos = useMemo(
    () => itens.filter((item) => item.ativo === false).length,
    [itens]
  );

  const totalSemEstoque = useMemo(
    () =>
      itensAtivos.filter(
        (item) => !isCategoriaServico(item.categoria) && Number(item.quantidade_atual || 0) <= 0
      ).length,
    [itensAtivos]
  );

  const totalEstoqueBaixo = useMemo(
    () =>
      itensAtivos.filter(
        (item) =>
          !isCategoriaServico(item.categoria) &&
          Number(item.quantidade_atual || 0) <= Number(item.estoque_minimo || 0)
      ).length,
    [itensAtivos]
  );

  const itensFiltrados = itens.filter((item) => {
    const isAtivo = item.ativo !== false;
    if (filtroStatus === "ativos" && !isAtivo) return false;
    if (filtroStatus === "inativos" && isAtivo) return false;

    const q = busca.trim().toLowerCase();
    if (!q) return true;

    return (
      (item.nome || "").toLowerCase().includes(q) ||
      (item.codigo_interno || "").toLowerCase().includes(q) ||
      (item.sku || "").toLowerCase().includes(q) ||
      (item.codigo_barras || "").toLowerCase().includes(q) ||
      (item.marca || "").toLowerCase().includes(q) ||
      (item.categoria || "").toLowerCase().includes(q) ||
      (item.subcategoria || "").toLowerCase().includes(q) ||
      (item.fornecedor_principal || "").toLowerCase().includes(q) ||
      (item.localizacao || "").toLowerCase().includes(q)
    );
  });

  const totalPaginas = Math.max(1, Math.ceil(itensFiltrados.length / itensPorPagina));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const itensPaginados = itensFiltrados.slice(
    (paginaSegura - 1) * itensPorPagina,
    paginaSegura * itensPorPagina
  );

  return (
    <div className="pb-32 animate-fade-in">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <p className="text-sm text-slate-500">Gerencie seus materiais, produtos, movimentações e reposição.</p>

        {podeGerenciar && (
          <button
            type="button"
            onClick={abrirCriacao}
            className="px-4 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 flex items-center gap-2 shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4"></path>
            </svg>
            Novo Item
          </button>
        )}
      </div>

      {/* Dashboard de Resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-full bg-blue-50 text-[#0F4C81] flex items-center justify-center shrink-0">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path></svg>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Itens Ativos</p>
            <h3 className="text-2xl font-bold text-slate-800">{itensAtivos.length}</h3>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-500 flex items-center justify-center shrink-0">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Estoque Baixo</p>
            <h3 className="text-2xl font-bold text-red-600">{totalEstoqueBaixo}</h3>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex items-center gap-4 hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-full bg-green-50 text-green-600 flex items-center justify-center shrink-0">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-500">Custo Total em Estoque</p>
            <h3 className="text-2xl font-bold text-slate-800">
              {formatMoeda(
                itensAtivos.reduce((total, item) => {
                  if (isCategoriaServico(item.categoria)) return total;
                  const qtd = Math.max(0, Number(item.quantidade_atual || 0));
                  return total + qtd * Number(item.custo_medio || 0);
                }, 0)
              )}
            </h3>
          </div>
        </div>
      </div>

      {/* Faixa Compacta de Indicadores Rápidos */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Sem estoque</span>
          <span className={`text-sm font-bold ${totalSemEstoque > 0 ? "text-red-600" : "text-slate-700"}`}>
            {totalSemEstoque}
          </span>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">Inativos</span>
          <span className="text-sm font-bold text-slate-700">{totalInativos}</span>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Ent. / Saí. mês</span>
          <span className="text-xs font-bold whitespace-nowrap">
            <span className="text-emerald-600">+{formatQtd(resumoMes.entradas)}</span>
            <span className="text-slate-400 mx-1">/</span>
            <span className="text-orange-600">-{formatQtd(resumoMes.saidas)}</span>
          </span>
        </div>

        <div className="bg-white rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">Perdas e ajustes</span>
          <span className="text-xs font-bold text-amber-700 whitespace-nowrap">
            {formatMoeda(resumoMes.valorPerdasAjustes)}
          </span>
        </div>
      </div>

      {erroCarga && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          {erroCarga}
        </div>
      )}

      {/* Navegação por Abas */}
      <div className="flex gap-2 mb-6 border-b border-slate-200 overflow-x-auto">
        <button
          type="button"
          onClick={() => setAbaAtiva("itens")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            abaAtiva === "itens"
              ? "border-[#0F4C81] text-[#0F4C81]"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Itens em Estoque
        </button>

        <button
          type="button"
          onClick={() => setAbaAtiva("reposicao")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
            abaAtiva === "reposicao"
              ? "border-[#0F4C81] text-[#0F4C81]"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Reposição
          {totalEstoqueBaixo > 0 && (
            <span className="px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700 font-bold">
              {totalEstoqueBaixo}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setAbaAtiva("movimentacoes")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            abaAtiva === "movimentacoes"
              ? "border-[#0F4C81] text-[#0F4C81]"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Movimentações
        </button>

        <button
          type="button"
          onClick={() => setAbaAtiva("graficos")}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            abaAtiva === "graficos"
              ? "border-[#0F4C81] text-[#0F4C81]"
              : "border-transparent text-slate-500 hover:text-slate-700"
          }`}
        >
          Gráficos
        </button>
      </div>

      {abaAtiva === "itens" && (
        <div className="space-y-4">
          {/* Barra de Busca e Filtro de Status */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 justify-between items-center">
            <div className="relative w-full sm:w-96">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <SearchIcon />
              </div>
              <input
                type="text"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPaginaAtual(1);
                }}
                placeholder="Buscar por nome, código, SKU, EAN, marca ou local..."
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg w-full sm:w-auto justify-center">
              {[
                { id: "ativos", label: "Ativos" },
                { id: "inativos", label: "Inativos" },
                { id: "todos", label: "Todos" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setFiltroStatus(st.id);
                    setPaginaAtual(1);
                  }}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    filtroStatus === st.id
                      ? "bg-white text-[#0F4C81] shadow-sm"
                      : "text-slate-600 hover:text-slate-800"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-visible">
            <div className="overflow-x-auto overflow-y-visible">
              <table className="w-full text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4 font-semibold">Cód / SKU</th>
                    <th className="p-4 font-semibold">Produto</th>
                    <th className="p-4 font-semibold">Categoria</th>
                    <th className="p-4 font-semibold">Localização</th>
                    <th className="p-4 font-semibold text-right">Custo / Venda</th>
                    <th className="p-4 font-semibold text-right">Saldo Atual</th>
                    <th className="p-4 font-semibold text-center">Status</th>
                    <th className="p-4 font-semibold text-center w-20">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan="8" className="p-8 text-center text-slate-500">
                        Carregando estoque...
                      </td>
                    </tr>
                  ) : itensFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="p-8 text-center text-slate-500">
                        Nenhum item encontrado para o filtro selecionado.
                      </td>
                    </tr>
                  ) : (
                    itensPaginados.map((item) => {
                      const isAtivo = item.ativo !== false;
                      const isBaixo =
                        item.categoria !== "Serviço" &&
                        Number(item.quantidade_atual || 0) <= Number(item.estoque_minimo || 0);

                      return (
                        <tr
                          key={item.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            !isAtivo ? "opacity-60 bg-slate-50/40" : ""
                          }`}
                        >
                          <td className="p-4 font-mono text-xs text-slate-600">
                            <div className="font-bold text-[#0F4C81]">
                              {item.codigo_interno || "—"}
                            </div>
                            {item.sku && (
                              <div className="text-[11px] text-slate-400">SKU: {item.sku}</div>
                            )}
                          </td>

                          <td className="p-4">
                            <div className="text-slate-800 font-medium">{item.nome}</div>
                            <div className="text-xs text-slate-400 flex flex-wrap gap-2 mt-0.5">
                              {item.marca && <span>Marca: {item.marca}</span>}
                              {item.fornecedor_principal && (
                                <span>• Forn.: {item.fornecedor_principal}</span>
                              )}
                            </div>
                          </td>

                          <td className="p-4 text-slate-500 text-xs">
                            <span
                              className={`px-2 py-1 rounded font-semibold ${
                                item.categoria === "Serviço"
                                  ? "bg-purple-100 text-purple-700"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {item.categoria}
                            </span>
                            {item.subcategoria && (
                              <div className="text-[11px] text-slate-400 mt-1">
                                {item.subcategoria}
                              </div>
                            )}
                          </td>

                          <td className="p-4 text-xs text-slate-600">
                            {item.localizacao || <span className="text-slate-300">—</span>}
                          </td>

                          <td className="p-4 text-right text-xs">
                            <div className="text-slate-500">
                              Custo: {formatMoeda(item.custo_medio)}
                            </div>
                            <div className="font-bold text-[#1B9C85]">
                              Venda: {formatMoeda(item.preco_venda)}
                            </div>
                          </td>

                          <td className="p-4 text-right">
                            {item.categoria === "Serviço" ? (
                              <span className="text-slate-400 text-sm">-</span>
                            ) : (
                              <div className="flex flex-col items-end">
                                <span
                                  className={`font-bold ${
                                    isBaixo && isAtivo ? "text-red-500" : "text-slate-800"
                                  }`}
                                >
                                  {item.quantidade_atual}{" "}
                                  <span className="font-normal text-xs text-slate-500">
                                    {item.unidade_medida}
                                  </span>
                                </span>
                                {isBaixo && isAtivo && (
                                  <span className="text-[10px] text-red-500 bg-red-50 px-2 py-0.5 rounded-full mt-1 font-bold uppercase tracking-wider">
                                    Estoque Baixo
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="p-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                isAtivo
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {isAtivo ? "Ativo" : "Inativo"}
                            </span>
                          </td>

                          <td className="p-4 text-center relative">
                            <button
                              type="button"
                              onClick={(e) => toggleMenu(e, item.id)}
                              className={`p-2 rounded-lg transition-colors ${
                                menuAbertoId === item.id
                                  ? "bg-slate-200 text-[#0F4C81]"
                                  : "text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              <MenuIcon />
                            </button>

                            {menuAbertoId === item.id && (
                              <div className="absolute right-12 top-1/2 -translate-y-1/2 w-44 bg-white rounded-xl shadow-xl border border-slate-100 py-1.5 z-50 animate-fade-in origin-right">
                                {item.categoria !== "Serviço" && isAtivo && podeMovimentar && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        abrirMovimentacao(item);
                                        setMenuAbertoId(null);
                                      }}
                                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#1B9C85] flex items-center gap-3 transition-colors"
                                    >
                                      <MoveIcon /> Mover ⇄
                                    </button>
                                    <div className="h-px bg-slate-100 my-1 mx-3"></div>
                                  </>
                                )}

                                {podeGerenciar && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      abrirEdicao(item);
                                      setMenuAbertoId(null);
                                    }}
                                    className="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-[#0F4C81] flex items-center gap-3 transition-colors"
                                  >
                                    <EditIcon /> Editar Item
                                  </button>
                                )}

                                {item.categoria !== "Serviço" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      abrirHistorico(item);
                                      setMenuAbertoId(null);
                                    }}
                                    className="w-full text-left px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 hover:text-indigo-600 flex items-center gap-3 transition-colors"
                                  >
                                    <HistoryIcon /> Ver Extrato
                                  </button>
                                )}

                                {isAtivo && podeGerenciar && (
                                  <>
                                    <div className="h-px bg-slate-100 my-1 mx-3"></div>
                                    <button
                                      type="button"
                                      onClick={() => inativarProduto(item)}
                                      className="w-full text-left px-4 py-2 text-sm text-red-500 hover:bg-red-50 flex items-center gap-3 transition-colors font-medium"
                                    >
                                      <TrashIcon /> Inativar Item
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
              totalItens={itensFiltrados.length}
              itensPorPagina={itensPorPagina}
              onMudarPagina={setPaginaAtual}
              onMudarItensPorPagina={setItensPorPagina}
            />
          </div>
        </div>
      )}

      {abaAtiva === "reposicao" && (
        <ReposicaoTab refreshKey={refreshKey} produtos={itens} onMoverProduto={abrirMovimentacao} />
      )}

      {abaAtiva === "movimentacoes" && (
        <HistoricoMovimentacoesTab produtos={itens} refreshKey={refreshKey} />
      )}

      {abaAtiva === "graficos" && (
        <GraficosEstoque produtos={itensAtivos} todosProdutos={itens} refreshKey={refreshKey} />
      )}

      {/* Modais */}
      <ModalNovoItemEstoque
        isOpen={isNovoItemOpen}
        onClose={() => setIsNovoItemOpen(false)}
        onSuccess={() => fetchProdutos({ silencioso: true })}
        itemParaEditar={produtoSelecionado}
      />

      <ModalMovimentacaoEstoque
        isOpen={isMovimentacaoOpen}
        onClose={() => setIsMovimentacaoOpen(false)}
        onSuccess={() => fetchProdutos({ silencioso: true })}
        produto={produtoSelecionado}
      />

      <ModalHistoricoProduto
        isOpen={isHistoricoOpen}
        onClose={() => setIsHistoricoOpen(false)}
        produto={produtoSelecionado}
        refreshKey={refreshKey}
      />
    </div>
  );
}