import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/supabaseClient";

const formatMoeda = (v) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(v || 0)
  );

const formatQtd = (v) =>
  Number(Number(v || 0).toFixed(3)).toLocaleString("pt-BR");

const isVendaValidaParaRanking = (status) => {
  const st = String(status || "").trim().toLowerCase();
  if (!st) return false;
  if (st.includes("cancel") || st.includes("orç") || st.includes("orc")) {
    return false;
  }
  return true;
};

function BarChartEntradasSaidas({ dados }) {
  const maxValor = Math.max(
    1,
    ...dados.flatMap((d) => [d.entradas, d.saidas])
  );

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h4 className="text-base font-bold text-[#0F4C81]">
            Entradas x Saídas por Período
          </h4>
          <p className="text-xs text-slate-500">
            Volume físico movimentado no ledger
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <span className="flex items-center gap-1.5 text-[#1B9C85]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1B9C85]" />
            Entradas
          </span>
          <span className="flex items-center gap-1.5 text-orange-500">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
            Saídas
          </span>
        </div>
      </div>

      {dados.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-sm text-slate-400">
          Sem movimentações no período selecionado.
        </div>
      ) : (
        <div className="h-52 flex items-end gap-3 pt-4 border-b border-slate-100 pb-2 overflow-x-auto">
          {dados.map((d) => {
            const hEntrada = Math.round((d.entradas / maxValor) * 100);
            const hSaida = Math.round((d.saidas / maxValor) * 100);
            return (
              <div
                key={d.chave}
                className="flex-1 min-w-[44px] flex flex-col items-center gap-1.5"
                title={`${d.label}: +${formatQtd(d.entradas)} entrada / -${formatQtd(d.saidas)} saída`}
              >
                <div className="w-full h-36 flex items-end justify-center gap-1">
                  <div
                    style={{ height: `${hEntrada}%` }}
                    className="w-3 bg-[#1B9C85] rounded-t transition-all duration-300 min-h-[2px]"
                  />
                  <div
                    style={{ height: `${hSaida}%` }}
                    className="w-3 bg-orange-500 rounded-t transition-all duration-300 min-h-[2px]"
                  />
                </div>
                <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LineChartEvolucaoValor({ pontos }) {
  if (!pontos.length) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <h4 className="text-base font-bold text-[#0F4C81]">
          Evolução do Valor do Estoque
        </h4>
        <p className="text-xs text-slate-500 mb-4">
          Custo total estimado ao longo do período
        </p>
        <div className="h-52 flex items-center justify-center text-sm text-slate-400">
          Sem dados suficientes para exibir a evolução.
        </div>
      </div>
    );
  }

  const valores = pontos.map((p) => p.valor);
  const minVal = Math.min(...valores);
  const maxVal = Math.max(...valores);
  const amplitude = maxVal - minVal || 1;

  const width = 480;
  const height = 160;
  const padX = 16;
  const padY = 16;

  const coords = pontos.map((p, idx) => {
    const x =
      pontos.length === 1
        ? width / 2
        : padX + (idx / (pontos.length - 1)) * (width - padX * 2);
    const norm = (p.valor - minVal) / amplitude;
    const y = height - padY - norm * (height - padY * 2);
    return { ...p, x, y };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPoints =
    coords.length > 1
      ? `${coords[0].x},${height - padY} ${polylinePoints} ${coords[coords.length - 1].x},${height - padY}`
      : "";

  const ultimoValor = valores[valores.length - 1];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <h4 className="text-base font-bold text-[#0F4C81]">
            Evolução do Valor do Estoque
          </h4>
          <p className="text-xs text-slate-500">
            Custo médio acumulado no período
          </p>
        </div>
        <span className="text-sm font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
          {formatMoeda(ultimoValor)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44 overflow-visible"
      >
        {areaPoints && <polygon points={areaPoints} fill="rgba(15, 76, 129, 0.10)" />}
        {coords.length > 1 && (
          <polyline
            fill="none"
            stroke="#0F4C81"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}
        {coords.map((c) => (
          <circle key={c.chave} cx={c.x} cy={c.y} r="3.5" fill="#1B9C85">
            <title>{`${c.label}: ${formatMoeda(c.valor)}`}</title>
          </circle>
        ))}
      </svg>

      <div className="flex justify-between text-[11px] text-slate-400 mt-1">
        <span>{coords[0]?.label}</span>
        {coords.length > 1 && <span>{coords[coords.length - 1]?.label}</span>}
      </div>
    </div>
  );
}

function RankingBarList({ titulo, subtitulo, itens, corBarra, renderDetalhe }) {
  const maxQtd = Math.max(1, ...itens.map((i) => i.quantidade));

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
      <div className="mb-4">
        <h4 className="text-base font-bold text-[#0F4C81]">{titulo}</h4>
        <p className="text-xs text-slate-500">{subtitulo}</p>
      </div>

      {itens.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-sm text-slate-400">
          Nenhum dado registrado no período.
        </div>
      ) : (
        <div className="space-y-3.5">
          {itens.map((item) => {
            const pct = Math.max(4, Math.round((item.quantidade / maxQtd) * 100));
            return (
              <div key={item.id} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-700 gap-2">
                  <span className="truncate">{item.nome}</span>
                  <span className="shrink-0 text-slate-600">
                    {renderDetalhe(item)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full transition-all duration-300 ${corBarra}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function GraficosEstoque({ produtos = [], todosProdutos, refreshKey = 0 }) {
  const [periodoDias, setPeriodoDias] = useState(30);
  const [loading, setLoading] = useState(true);
  const [seriesEntradasSaidas, setSeriesEntradasSaidas] = useState([]);
  const [evolucaoValor, setEvolucaoValor] = useState([]);
  const [maisVendidos, setMaisVendidos] = useState([]);
  const [maiorMovimentacao, setMaiorMovimentacao] = useState([]);

  const carregarDadosGraficos = useCallback(async (ativoRef) => {
    setLoading(true);
    try {
      const dataCorte = new Date();
      dataCorte.setDate(dataCorte.getDate() - periodoDias);
      const isoCorte = dataCorte.toISOString();

      const [
        { data: ledgerData, error: erroLedger },
        { data: itensVendaData, error: erroVendas },
      ] = await Promise.all([
        supabase
          .from("estoque_ledger")
          .select("produto_id, delta, custo_unitario, custo_total, created_at")
          .gte("created_at", isoCorte)
          .order("created_at", { ascending: true })
          .limit(5000),
        supabase
          .from("itens_venda")
          .select("venda_id, produto_id, descricao, quantidade, preco_unitario, created_at")
          .gte("created_at", isoCorte)
          .limit(5000),
      ]);

      if (!ativoRef.current) return;

      if (erroLedger) console.error("Erro ao buscar ledger para gráficos:", erroLedger);
      if (erroVendas) console.error("Erro ao buscar itens_venda para gráficos:", erroVendas);

      // Busca status apenas das vendas referenciadas pelos itens do período (evita corte de 1.000 linhas)
      const vendaIdsUnicos = Array.from(
        new Set((itensVendaData || []).map((i) => i.venda_id).filter(Boolean))
      );
      const statusPorVenda = new Map();
      const chunkSize = 200;
      for (let i = 0; i < vendaIdsUnicos.length; i += chunkSize) {
        const bloco = vendaIdsUnicos.slice(i, i + chunkSize);
        const { data: vendasChunk, error: erroStatus } = await supabase
          .from("vendas")
          .select("id, status")
          .in("id", bloco);
        if (erroStatus) {
          console.error("Erro ao buscar status de vendas para gráficos:", erroStatus);
        } else {
          for (const v of vendasChunk || []) {
            statusPorVenda.set(String(v.id), v.status);
          }
        }
      }

      if (!ativoRef.current) return;

      const listaCatalogo = todosProdutos && todosProdutos.length > 0 ? todosProdutos : produtos;
      const mapaProdutos = new Map(
        (listaCatalogo || []).map((p) => [
          String(p.id),
          {
            nome: p.nome,
            categoria: p.categoria,
            custoMedio: Number(p.custo_medio || 0),
            saldoAtual: Number(p.quantidade_atual || 0),
            unidade: p.unidade_medida || "un",
          },
        ])
      );

      const porDia = new Map();
      const volumePorProduto = new Map();
      let variacaoValorTotalPeriodo = 0;

      for (const ev of ledgerData || []) {
        const dt = new Date(ev.created_at);
        const chave = dt.toLocaleDateString("en-CA");
        const label = dt.toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
        });
        const delta = Number(ev.delta || 0);
        const prodId = String(ev.produto_id || "");
        const infoProd = mapaProdutos.get(prodId);
        const custoUnit =
          Number(ev.custo_unitario) > 0
            ? Number(ev.custo_unitario)
            : infoProd?.custoMedio || 0;
        const deltaValor =
          Number(ev.custo_total) > 0
            ? (delta >= 0 ? Number(ev.custo_total) : -Number(ev.custo_total))
            : delta * custoUnit;

        variacaoValorTotalPeriodo += deltaValor;

        const atualDia = porDia.get(chave) || {
          chave,
          label,
          entradas: 0,
          saidas: 0,
          deltaValor: 0,
        };
        if (delta > 0) atualDia.entradas += delta;
        if (delta < 0) atualDia.saidas += Math.abs(delta);
        atualDia.deltaValor += deltaValor;
        porDia.set(chave, atualDia);

        if (prodId) {
          volumePorProduto.set(
            prodId,
            (volumePorProduto.get(prodId) || 0) + Math.abs(delta)
          );
        }
      }

      const diasOrdenados = Array.from(porDia.values());
      setSeriesEntradasSaidas(diasOrdenados);

      const valorAtualTotal = (produtos || []).reduce((acc, p) => {
        const cat = String(p.categoria || "").trim().toLowerCase();
        if (cat === "serviço" || cat === "servico") return acc;
        return acc + Math.max(0, Number(p.quantidade_atual || 0)) * Number(p.custo_medio || 0);
      }, 0);

      let saldoValorCorrente = Math.max(0, valorAtualTotal - variacaoValorTotalPeriodo);
      const pontosValor = diasOrdenados.map((d) => {
        saldoValorCorrente = Math.max(0, saldoValorCorrente + d.deltaValor);
        return {
          chave: d.chave,
          label: d.label,
          valor: saldoValorCorrente,
        };
      });
      setEvolucaoValor(pontosValor);

      const vendidosMap = new Map();
      for (const item of itensVendaData || []) {
        const vendaStatus = statusPorVenda.get(String(item.venda_id || ""));
        if (!isVendaValidaParaRanking(vendaStatus)) continue;

        const chave = item.produto_id
          ? String(item.produto_id)
          : item.descricao || "Item";
        const infoProd = item.produto_id
          ? mapaProdutos.get(String(item.produto_id))
          : null;
        const nome = infoProd?.nome || item.descricao || "Produto";
        const qtd = Number(item.quantidade || 0);
        const receita = qtd * Number(item.preco_unitario || 0);

        const atual = vendidosMap.get(chave) || {
          id: chave,
          nome,
          quantidade: 0,
          receita: 0,
          unidade: infoProd?.unidade || "un",
        };
        atual.quantidade += qtd;
        atual.receita += receita;
        vendidosMap.set(chave, atual);
      }

      const topVendidos = Array.from(vendidosMap.values())
        .sort((a, b) => b.quantidade - a.quantidade)
        .slice(0, 5);
      setMaisVendidos(topVendidos);

      const topMovimentados = Array.from(volumePorProduto.entries())
        .map(([prodId, qtd]) => {
          const info = mapaProdutos.get(prodId);
          return {
            id: prodId,
            nome: info?.nome || `Item #${prodId.slice(0, 6)}`,
            quantidade: qtd,
            unidade: info?.unidade || "un",
          };
        })
        .sort((a, b) => b.quantidade - a.quantidade)
        .slice(0, 5);
      setMaiorMovimentacao(topMovimentados);
    } catch (err) {
      console.error("Erro ao carregar gráficos de estoque:", err);
    } finally {
      if (ativoRef.current) setLoading(false);
    }
  }, [periodoDias, produtos, todosProdutos]);

  useEffect(() => {
    const ativoRef = { current: true };
    carregarDadosGraficos(ativoRef);
    return () => {
      ativoRef.current = false;
    };
  }, [carregarDadosGraficos, refreshKey]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-800">
            Indicadores e Gráficos de Estoque
          </h3>
          <p className="text-xs text-slate-500">
            Análise baseada no ledger e nas vendas registradas
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1">
          {[
            { dias: 7, label: "7 dias" },
            { dias: 30, label: "30 dias" },
            { dias: 90, label: "90 dias" },
          ].map((op) => (
            <button
              key={op.dias}
              type="button"
              onClick={() => setPeriodoDias(op.dias)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                periodoDias === op.dias
                  ? "bg-[#0F4C81] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {op.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Gerando gráficos de estoque...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <BarChartEntradasSaidas dados={seriesEntradasSaidas} />
          <LineChartEvolucaoValor pontos={evolucaoValor} />
          <RankingBarList
            titulo="Produtos Mais Vendidos"
            subtitulo="Top 5 por quantidade vendida no período"
            itens={maisVendidos}
            corBarra="bg-[#1B9C85]"
            renderDetalhe={(i) =>
              `${formatQtd(i.quantidade)} ${i.unidade} • ${formatMoeda(i.receita)}`
            }
          />
          <RankingBarList
            titulo="Maior Volume de Movimentação"
            subtitulo="Top 5 por soma de entradas e saídas"
            itens={maiorMovimentacao}
            corBarra="bg-[#0F4C81]"
            renderDetalhe={(i) => `${formatQtd(i.quantidade)} ${i.unidade}`}
          />
        </div>
      )}
    </div>
  );
}