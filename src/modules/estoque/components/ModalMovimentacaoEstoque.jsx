import React, { useState, useEffect } from "react";
import { supabase } from "@/supabaseClient";
import Modal from "@/components/modals/Modal";

export default function ModalMovimentacaoEstoque({
  isOpen,
  onClose,
  onSuccess,
  produto,
  depositoId = null,
}) {
  const [tipo, setTipo] = useState("entrada");
  const [quantidade, setQuantidade] = useState("");
  const [custoUnitario, setCustoUnitario] = useState("");
  const [observacao, setObservacao] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTipo("entrada");
      setQuantidade("");
      setCustoUnitario("");
      setObservacao("");
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!produto) return null;

  const saldoAtual = Number(produto.quantidade_atual ?? produto.saldoTotal ?? 0);
  const isEntrada = tipo === "entrada";

  const mapearOrigemTipo = () => {
    if (tipo === "entrada") return "AJUSTE_ENTRADA";
    if (tipo === "ajuste_inventario") return "INVENTARIO";
    return "AJUSTE_SAIDA";
  };

  const handleSalvar = async () => {
    const qtdNum = parseFloat(quantidade);

    if (!quantidade || Number.isNaN(qtdNum) || qtdNum <= 0) {
      alert("Informe uma quantidade válida maior que zero.");
      return;
    }

    if (!isEntrada && !produto.permitir_saldo_negativo && saldoAtual - qtdNum < 0) {
      alert("Estoque insuficiente para esta saída!");
      return;
    }

    setIsSubmitting(true);

    try {
      const delta = isEntrada ? Math.abs(qtdNum) : -Math.abs(qtdNum);
      const idempotencyKey = `mov_manual:${produto.id}:${Date.now()}:${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const { error: ledgerError } = await supabase.rpc(
        "registrar_evento_estoque",
        {
          p_produto_id: produto.id,
          p_delta: delta,
          p_origem_tipo: mapearOrigemTipo(),
          p_origem_id: null,
          p_deposito_id: depositoId || produto.deposito_id || null,
          p_idempotency_key: idempotencyKey,
          p_observacao: observacao?.trim() || null,
        }
      );

      if (ledgerError) {
        throw new Error(ledgerError.message);
      }

      // Atualiza custo médio caso seja entrada com custo informado
      if (isEntrada && custoUnitario !== "") {
        const custoNum = parseFloat(custoUnitario);
        if (!Number.isNaN(custoNum) && custoNum >= 0) {
          const { error: custoError } = await supabase
            .from("produtos")
            .update({ custo_medio: custoNum })
            .eq("id", produto.id);

          if (custoError) {
            console.error("Aviso: falha ao atualizar custo_medio:", custoError);
          }
        }
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      alert(`Erro ao salvar movimentação: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div>
            <h3 className="text-lg font-bold text-[#0F4C81]">Nova Movimentação</h3>
            <p className="text-sm text-slate-500 font-medium mt-1">{produto.nome}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-xl"
          >
            &times;
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className={`w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none font-semibold ${
                  isEntrada
                    ? "text-emerald-600 focus:border-emerald-500"
                    : "text-orange-600 focus:border-orange-500"
                }`}
              >
                <option value="entrada">Entrada (+)</option>
                <option value="saida">Saída (-)</option>
                <option value="ajuste_inventario">Perda/Ajuste (-)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Qtd ({produto.unidade_medida || "un"})
              </label>
              <input
                type="number"
                step="0.001"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                placeholder="0"
                className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] font-bold"
              />
            </div>
          </div>

          {isEntrada && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Custo Unitário (Opcional)
              </label>
              <input
                type="number"
                step="0.0001"
                value={custoUnitario}
                onChange={(e) => setCustoUnitario(e.target.value)}
                placeholder="Ex: 24.50"
                className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Motivo / Observação (Opcional)
            </label>
            <textarea
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex: Compra NF 1234, ou Uso na OS #99"
              className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] resize-none h-20"
            />
          </div>

          <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex justify-between items-center text-sm">
            <span className="text-slate-600">Saldo atual:</span>
            <span className="font-bold text-slate-800">
              {saldoAtual} {produto.unidade_medida || "un"}
            </span>
          </div>
        </div>

        <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvar}
            disabled={isSubmitting}
            className={`px-4 py-2 text-white font-medium rounded-lg shadow-sm transition-colors flex items-center gap-2 ${
              isEntrada ? "bg-[#1B9C85] hover:bg-[#157a68]" : "bg-orange-500 hover:bg-orange-600"
            }`}
          >
            {isSubmitting ? "Processando..." : "Confirmar Movimentação"}
          </button>
        </div>
      </div>
    </Modal>
  );
}