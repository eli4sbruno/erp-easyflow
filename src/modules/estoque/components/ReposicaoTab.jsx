import React, { useEffect, useState } from "react";
import { buscarItensReposicao } from "@/services/estoqueService";

function formatarQtd(valor, unidade = "") {
  const num = Number(valor ?? 0);
  if (Number.isNaN(num)) return unidade ? `0 ${unidade}` : "0";
  const texto = Number(num.toFixed(3)).toLocaleString("pt-BR");
  return unidade ? `${texto} ${unidade}` : texto;
}

function formatarMoeda(valor) {
  const num = Number(valor ?? 0);
  return (Number.isNaN(num) ? 0 : num).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function ReposicaoTab({ refreshKey = 0, produtos = [], onMoverProduto }) {
  const [itens, setItens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let ativo = true;
    setLoading(true);
    setErro("");

    buscarItensReposicao()
      .then((dados) => {
        if (!ativo) return;
        const lista = Array.isArray(dados) ? [...dados] : [];
        lista.sort((a, b) => {
          const rA = String(a.status_reposicao || "").trim().toLowerCase() === "ruptura" ? 0 : 1;
          const rB = String(b.status_reposicao || "").trim().toLowerCase() === "ruptura" ? 0 : 1;
          if (rA !== rB) return rA - rB;
          return String(a.nome || "").localeCompare(String(b.nome || ""));
        });
        setItens(lista);
      })
      .catch((err) => {
        if (ativo) setErro(err?.message || "Erro ao carregar necessidade de reposição.");
      })
      .finally(() => {
        if (ativo) setLoading(false);
      });

    return () => {
      ativo = false;
    };
  }, [refreshKey]);

  if (loading) {
    return <p className="text-sm text-slate-500 py-4">Carregando necessidade de reposição...</p>;
  }

  if (erro) {
    return (
      <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
        {erro}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {itens.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          Nenhum produto abaixo do estoque mínimo no momento.
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-4 font-semibold">Produto</th>
                <th className="p-4 font-semibold">Categoria</th>
                <th className="p-4 font-semibold">Status</th>
                <th className="p-4 font-semibold text-right">Saldo Atual</th>
                <th className="p-4 font-semibold text-right">Mínimo</th>
                <th className="p-4 font-semibold text-right">Sugestão Compra</th>
                <th className="p-4 font-semibold text-right">Custo Médio</th>
                {onMoverProduto && <th className="p-4 font-semibold text-center">Ação</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itens.map((item) => {
                const isRuptura = String(item.status_reposicao || "").trim().toLowerCase() === "ruptura";
                const prodCompleto = (produtos || []).find((p) => String(p.id) === String(item.produto_id));
                return (
                  <tr key={item.produto_id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4 font-medium text-slate-800">{item.nome}</td>
                    <td className="p-4 text-slate-500">{item.categoria || "—"}</td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                          isRuptura
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {isRuptura ? "Ruptura" : "Crítico"}
                      </span>
                    </td>
                    <td className="p-4 text-right font-semibold text-red-600">
                      {formatarQtd(item.quantidade_atual, item.unidade_medida)}
                    </td>
                    <td className="p-4 text-right text-slate-700">
                      {formatarQtd(item.estoque_minimo, item.unidade_medida)}
                    </td>
                    <td className="p-4 text-right font-bold text-[#0F4C81]">
                      {formatarQtd(item.quantidade_sugerida, item.unidade_medida)}
                    </td>
                    <td className="p-4 text-right text-slate-700">
                      {formatarMoeda(item.custo_medio)}
                    </td>
                    {onMoverProduto && (
                      <td className="p-4 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onMoverProduto(
                              prodCompleto || {
                                id: item.produto_id,
                                nome: item.nome,
                                categoria: item.categoria,
                                unidade_medida: item.unidade_medida,
                                quantidade_atual: Number(item.quantidade_atual ?? 0),
                                estoque_minimo: Number(item.estoque_minimo ?? 0),
                                custo_medio: Number(item.custo_medio ?? 0),
                                ativo: true,
                              }
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#1B9C85] hover:bg-[#157a68] text-white text-xs font-semibold transition-colors"
                        >
                          Repor
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default ReposicaoTab;