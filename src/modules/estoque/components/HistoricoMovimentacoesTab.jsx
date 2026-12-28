import React, { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/supabaseClient";

const LABELS_ORIGEM = {
  COMPRA_FORNECEDOR: "Compra de fornecedor",
  DEVOLUCAO_CLIENTE: "Devolução de cliente",
  PRODUCAO_FINALIZADA: "Produção finalizada",
  TRANSFERENCIA_RECEBIDA: "Transferência recebida",
  AJUSTE_POSITIVO: "Ajuste positivo",
  ENTRADA_MANUAL: "Entrada manual",
  AJUSTE_ENTRADA: "Entrada manual",
  VENDA_REALIZADA: "Venda realizada",
  VENDA: "Venda",
  ESTORNO_VENDA: "Estorno de venda",
  CONSUMO_PRODUCAO: "Consumo na produção",
  PRODUCAO: "Consumo em O.S",
  ESTORNO_PRODUCAO: "Estorno de O.S",
  PRODUCAO_CONSUMO: "Consumo em O.S",
  PRODUCAO_ESTORNO: "Estorno de O.S",
  PERDA_AVARIA: "Perda ou avaria",
  DEVOLUCAO_FORNECEDOR: "Devolução ao fornecedor",
  TRANSFERENCIA_ENVIADA: "Transferência enviada",
  USO_INTERNO: "Uso interno",
  AJUSTE_NEGATIVO: "Ajuste negativo",
  AJUSTE_SAIDA: "Saída manual",
  BAIXA_MANUAL_AUTORIZADA: "Baixa manual autorizada",
  INATIVACAO: "Inativação do item",
  INVENTARIO: "Ajuste de inventário",
};

const formatQtd = (valor, unidade = "") => {
  const num = Number(valor ?? 0);
  if (Number.isNaN(num)) return unidade ? `0 ${unidade}` : "0";
  const texto = Number(num.toFixed(3)).toLocaleString("pt-BR");
  return unidade ? `${texto} ${unidade}` : texto;
};

const formatDataHora = (iso) => {
  if (!iso) return "---";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export function HistoricoMovimentacoesTab({ produtos = [], refreshKey = 0 }) {
  const [eventos, setEventos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  // Filtros
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [filtroProduto, setFiltroProduto] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroResponsavel, setFiltroResponsavel] = useState("");
  const [buscaDocumento, setBuscaDocumento] = useState("");

  const carregarMovimentacoes = useCallback(async (ativoRef) => {
    setLoading(true);
    setErro("");

    try {
      const { data, error } = await supabase
        .from("estoque_ledger")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1000);

      if (!ativoRef.current) return;

      if (error) {
        console.error("Erro ao carregar histórico de movimentações:", error);
        setErro(error.message || "Erro ao carregar movimentações do ledger.");
      } else {
        setEventos(data || []);
      }
    } catch (err) {
      if (!ativoRef.current) return;
      console.error("Erro inesperado ao carregar movimentações:", err);
      setErro(err?.message || "Erro ao carregar movimentações do ledger.");
    } finally {
      if (ativoRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ativoRef = { current: true };
    carregarMovimentacoes(ativoRef);
    return () => {
      ativoRef.current = false;
    };
  }, [carregarMovimentacoes, refreshKey]);

  const mapaProdutos = useMemo(() => {
    const map = new Map();
    for (const p of produtos || []) {
      map.set(String(p.id), p);
    }
    return map;
  }, [produtos]);

  // Reconstrói saldo anterior e saldo posterior retrocedendo a partir do saldo atual de cada produto
  const eventosComSaldos = useMemo(() => {
    const saldoCorrentePorProduto = new Map();
    for (const p of produtos || []) {
      saldoCorrentePorProduto.set(String(p.id), Number(p.quantidade_atual || 0));
    }

    return eventos.map((ev) => {
      const prodId = String(ev.produto_id || "");
      const prod = mapaProdutos.get(prodId);
      const delta = Number(ev.delta || 0);

      const saldoPosterior = saldoCorrentePorProduto.has(prodId)
        ? saldoCorrentePorProduto.get(prodId)
        : 0;
      const saldoAnterior = Number((saldoPosterior - delta).toFixed(4));

      saldoCorrentePorProduto.set(prodId, saldoAnterior);

      const tipoLabel = LABELS_ORIGEM[ev.origem_tipo] || ev.origem_tipo || "Movimentação";
      const documento =
        ev.documento_relacionado ||
        ev.numero_documento ||
        ev.nota_fiscal ||
        ev.origem_id ||
        "";

      return {
        ...ev,
        produtoNome: prod?.nome || `Item #${prodId.slice(0, 6)}`,
        produtoCodigo: prod?.codigo_interno || "",
        unidade: prod?.unidade_medida || "UN",
        deltaNum: delta,
        saldoAnterior,
        saldoPosterior,
        tipoLabel,
        documentoTexto: String(documento),
        responsavelTexto: ev.responsavel_nome || "Sistema",
      };
    });
  }, [eventos, produtos, mapaProdutos]);

  const responsaveisUnicos = useMemo(() => {
    const setResp = new Set();
    for (const ev of eventosComSaldos) {
      if (ev.responsavelTexto) setResp.add(ev.responsavelTexto);
    }
    return Array.from(setResp).sort((a, b) => a.localeCompare(b));
  }, [eventosComSaldos]);

  const tiposUnicos = useMemo(() => {
    const mapTipos = new Map();
    for (const ev of eventosComSaldos) {
      if (ev.origem_tipo) {
        mapTipos.set(ev.origem_tipo, ev.tipoLabel);
      }
    }
    return Array.from(mapTipos.entries());
  }, [eventosComSaldos]);

  const movimentacoesFiltradas = useMemo(() => {
    const qDoc = buscaDocumento.trim().toLowerCase();

    return eventosComSaldos.filter((ev) => {
      if (filtroProduto && String(ev.produto_id) !== filtroProduto) return false;
      if (filtroTipo && ev.origem_tipo !== filtroTipo) return false;
      if (filtroResponsavel && ev.responsavelTexto !== filtroResponsavel) return false;

      if (dataInicio) {
        const dtEv = ev.created_at ? new Date(ev.created_at).toLocaleDateString("en-CA") : "";
        if (dtEv < dataInicio) return false;
      }

      if (dataFim) {
        const dtEv = ev.created_at ? new Date(ev.created_at).toLocaleDateString("en-CA") : "";
        if (dtEv > dataFim) return false;
      }

      if (qDoc) {
        const bateDoc = ev.documentoTexto.toLowerCase().includes(qDoc);
        const bateObs = (ev.observacao || "").toLowerCase().includes(qDoc);
        const bateProd = ev.produtoNome.toLowerCase().includes(qDoc);
        const bateDestino = (ev.destino || "").toLowerCase().includes(qDoc);
        const bateForn = (ev.fornecedor || "").toLowerCase().includes(qDoc);
        if (!bateDoc && !bateObs && !bateProd && !bateDestino && !bateForn) {
          return false;
        }
      }

      return true;
    });
  }, [
    eventosComSaldos,
    filtroProduto,
    filtroTipo,
    filtroResponsavel,
    dataInicio,
    dataFim,
    buscaDocumento,
  ]);

  const limparFiltros = () => {
    setDataInicio("");
    setDataFim("");
    setFiltroProduto("");
    setFiltroTipo("");
    setFiltroResponsavel("");
    setBuscaDocumento("");
  };

  const exportarCSV = () => {
    if (movimentacoesFiltradas.length === 0) return;

    const cabecalho = [
      "Data/Hora",
      "Codigo",
      "Produto",
      "Tipo",
      "Quantidade",
      "Unidade",
      "Saldo Anterior",
      "Saldo Posterior",
      "Documento/Origem",
      "Destino/Fornecedor",
      "Responsavel",
      "Observacao",
    ];

    const fmtCsvNum = (n) => Number(n ?? 0).toString().replace(".", ",");

    const linhas = movimentacoesFiltradas.map((ev) => [
      formatDataHora(ev.created_at),
      ev.produtoCodigo,
      ev.produtoNome,
      ev.tipoLabel,
      fmtCsvNum(ev.deltaNum),
      ev.unidade,
      fmtCsvNum(ev.saldoAnterior),
      fmtCsvNum(ev.saldoPosterior),
      ev.documentoTexto,
      ev.destino || ev.fornecedor || "",
      ev.responsavelTexto,
      (ev.observacao || "").replace(/[\r\n]+/g, " "),
    ]);

    const csv = [cabecalho, ...linhas]
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
          .join(";")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `movimentacoes-estoque-${new Date().toLocaleDateString("en-CA")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Barra de Filtros */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0F4C81]">
              Livro de Movimentações (Ledger)
            </h3>
            <p className="text-xs text-slate-500">
              Histórico permanente com rastreabilidade de saldo anterior e posterior
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={limparFiltros}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
            >
              Limpar Filtros
            </button>
            <button
              type="button"
              onClick={exportarCSV}
              disabled={movimentacoesFiltradas.length === 0}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#1B9C85] hover:bg-[#157a68] text-white rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Data Inicial
            </label>
            <input
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Data Final
            </label>
            <input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Produto
            </label>
            <select
              value={filtroProduto}
              onChange={(e) => setFiltroProduto(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="">Todos os produtos</option>
              {(produtos || []).map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.nome}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Tipo de Movimentação
            </label>
            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="">Todos os tipos</option>
              {tiposUnicos.map(([valor, label]) => (
                <option key={valor} value={valor}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Responsável
            </label>
            <select
              value={filtroResponsavel}
              onChange={(e) => setFiltroResponsavel(e.target.value)}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs bg-white focus:outline-none focus:border-[#0F4C81]"
            >
              <option value="">Todos</option>
              {responsaveisUnicos.map((resp) => (
                <option key={resp} value={resp}>
                  {resp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Documento / Busca
            </label>
            <input
              type="text"
              value={buscaDocumento}
              onChange={(e) => setBuscaDocumento(e.target.value)}
              placeholder="Pedido, NF, O.S, obs..."
              className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:border-[#0F4C81]"
            />
          </div>
        </div>
      </div>

      {erro && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {erro}
        </div>
      )}

      {/* Tabela de Histórico */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="p-3.5 font-semibold">Data</th>
                <th className="p-3.5 font-semibold">Produto</th>
                <th className="p-3.5 font-semibold">Tipo</th>
                <th className="p-3.5 font-semibold text-right">Quantidade</th>
                <th className="p-3.5 font-semibold text-right">Saldo Anterior</th>
                <th className="p-3.5 font-semibold text-right">Saldo Posterior</th>
                <th className="p-3.5 font-semibold">Origem / Doc</th>
                <th className="p-3.5 font-semibold">Responsável</th>
                <th className="p-3.5 font-semibold">Observação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="9" className="p-8 text-center text-slate-500">
                    Carregando histórico de movimentações...
                  </td>
                </tr>
              ) : movimentacoesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan="9" className="p-8 text-center text-slate-500">
                    Nenhuma movimentação encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                movimentacoesFiltradas.map((ev) => {
                  const isEntrada = ev.deltaNum > 0;
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3.5 text-slate-500 whitespace-nowrap">
                        {formatDataHora(ev.created_at)}
                      </td>

                      <td className="p-3.5 font-medium text-slate-800">
                        {ev.produtoCodigo && (
                          <span className="font-mono text-[11px] text-[#0F4C81] mr-1.5">
                            [{ev.produtoCodigo}]
                          </span>
                        )}
                        {ev.produtoNome}
                      </td>

                      <td className="p-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            isEntrada
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {ev.tipoLabel}
                        </span>
                      </td>

                      <td
                        className={`p-3.5 text-right font-bold whitespace-nowrap ${
                          isEntrada ? "text-emerald-600" : "text-orange-600"
                        }`}
                      >
                        {isEntrada ? `+${formatQtd(ev.deltaNum)}` : formatQtd(ev.deltaNum)}{" "}
                        <span className="font-normal text-slate-400">{ev.unidade}</span>
                      </td>

                      <td className="p-3.5 text-right text-slate-500 whitespace-nowrap">
                        {formatQtd(ev.saldoAnterior, ev.unidade)}
                      </td>

                      <td className="p-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                        {formatQtd(ev.saldoPosterior, ev.unidade)}
                      </td>

                      <td className="p-3.5 font-mono text-slate-600 whitespace-nowrap">
                        {ev.documentoTexto ? `#${ev.documentoTexto}` : "—"}
                      </td>

                      <td className="p-3.5 text-slate-600 truncate max-w-[140px]" title={ev.responsavelTexto}>
                        {ev.responsavelTexto}
                      </td>

                      <td className="p-3.5 text-slate-500 max-w-[220px] truncate" title={ev.observacao || ""}>
                        {ev.observacao || "—"}
                        {ev.anexo_url && (
                          <a
                            href={ev.anexo_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 text-[#0F4C81] underline font-semibold"
                          >
                            Anexo
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {!loading && movimentacoesFiltradas.length > 0 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex justify-between">
            <span>
              Exibindo <strong>{movimentacoesFiltradas.length}</strong> registro(s)
            </span>
            <span>Ordenado do mais recente para o mais antigo</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default HistoricoMovimentacoesTab;