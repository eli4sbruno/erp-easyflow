import React, { useState } from "react";
import { registrarMovimentacao } from "@/services/estoqueService";

export function EntradaSaidaForm({ modo = "entrada", produtos = [], onSucesso }) {
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [custoUnitario, setCustoUnitario] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const isEntrada = modo === "entrada";
  const tipoMovimentacao = isEntrada ? "ENTRADA" : "SAIDA";

  const produtosFisicos = produtos.filter(
    (p) => String(p.categoria || "").trim().toLowerCase() !== "serviço" &&
           String(p.categoria || "").trim().toLowerCase() !== "servico"
  );

  const produtoSelecionado = produtosFisicos.find((p) => p.id === produtoId);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");

    const qtdNum = parseFloat(quantidade);
    if (!produtoId) {
      setErro("Selecione um produto.");
      return;
    }

    if (!quantidade || Number.isNaN(qtdNum) || qtdNum <= 0) {
      setErro("Informe uma quantidade válida maior que zero.");
      return;
    }

    if (
      !isEntrada &&
      produtoSelecionado &&
      Number(produtoSelecionado.quantidade_atual || 0) - qtdNum < 0
    ) {
      setErro("Estoque insuficiente para esta saída.");
      return;
    }

    setSalvando(true);

    try {
      await registrarMovimentacao({
        produto_id: produtoId,
        tipo_movimentacao: tipoMovimentacao,
        quantidade: qtdNum,
        custo_unitario: isEntrada && custoUnitario !== "" ? parseFloat(custoUnitario) : null,
        observacao,
      });

      setProdutoId("");
      setQuantidade("");
      setCustoUnitario("");
      setObservacao("");
      onSucesso?.();
    } catch (err) {
      setErro(err.message || "Não foi possível registrar a movimentação.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-4"
    >
      <div className="border-b border-slate-100 pb-3">
        <h3 className="text-lg font-bold text-[#0F4C81]">
          {isEntrada ? "Registrar Entrada de Estoque" : "Registrar Saída de Estoque"}
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          {isEntrada
            ? "Adiciona saldo e recalcula o custo médio automaticamente."
            : "Desconta do saldo atual com validação de estoque disponível."}
        </p>
      </div>

      {erro && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {erro}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">Produto</label>
          <select
            value={produtoId}
            onChange={(e) => setProdutoId(e.target.value)}
            required
            className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white focus:outline-none focus:border-[#0F4C81]"
          >
            <option value="">Selecione o produto</option>
            {produtosFisicos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} — Saldo: {Number(p.quantidade_atual || 0)} {p.unidade_medida || "un"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Quantidade {produtoSelecionado?.unidade_medida ? `(${produtoSelecionado.unidade_medida})` : ""}
          </label>
          <input
            type="number"
            step="0.001"
            min="0.001"
            placeholder="0"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
            required
            className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-bold focus:outline-none focus:border-[#0F4C81]"
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 ${isEntrada ? "md:grid-cols-3" : ""} gap-4`}>
        {isEntrada && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Custo Unitário (R$)
            </label>
            <input
              type="number"
              step="0.0001"
              min="0"
              placeholder="Opcional (ex: 24.50)"
              value={custoUnitario}
              onChange={(e) => setCustoUnitario(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
            />
          </div>
        )}

        <div className={isEntrada ? "md:col-span-2" : ""}>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {isEntrada ? "Fornecedor / Nota / Referência" : "Motivo / Observação"}
          </label>
          <input
            type="text"
            placeholder={
              isEntrada
                ? "Ex.: Compra NF 1234"
                : "Ex.: Consumo interno, perda, amostra"
            }
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
          />
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={salvando}
          className={`px-5 py-2.5 text-white text-sm font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-60 ${
            isEntrada
              ? "bg-[#1B9C85] hover:bg-[#157a68]"
              : "bg-orange-500 hover:bg-orange-600"
          }`}
        >
          {salvando
            ? "Salvando..."
            : isEntrada
            ? "Confirmar Entrada"
            : "Confirmar Saída"}
        </button>
      </div>
    </form>
  );
}