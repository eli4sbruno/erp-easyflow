import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/supabaseClient";
import Modal from "@/components/modals/Modal";
import { toast } from "@/services/feedback";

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
  const idempotencyKeyRef = useRef("");

  const gerarNovaChave = (prodId) =>
    `mov_manual:${prodId || "item"}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

  useEffect(() => {
    if (isOpen) {
      setTipo("entrada");
      setQuantidade("");
      setCustoUnitario("");
      setObservacao("");
      setIsSubmitting(false);
      idempotencyKeyRef.current = gerarNovaChave(produto?.id);
    }
  }, [isOpen, produto?.id]);

  if (!produto) return null;

  const saldoAtual = Number(produto.quantidade_atual ?? produto.saldoTotal ?? 0);
  const custoMedioAtual = Number(produto.custo_medio ?? 0);
  const isEntrada = tipo === "entrada";

  const mapearOrigemTipo = () => {
    if (tipo === "entrada") return "AJUSTE_ENTRADA";
    if (tipo === "ajuste_inventario") return "INVENTARIO";
    return "AJUSTE_SAIDA";
  };

  const handleSalvar = async () => {
    if (isSubmitting) return;
    const qtdNum = parseFloat(quantidade);

    if (!quantidade || Number.isNaN(qtdNum) || qtdNum <= 0) {
      toast.warning("Informe uma quantidade válida maior que zero.");
      return;
    }

    if (isEntrada && custoUnitario !== "") {
      const custoCheck = parseFloat(custoUnitario);
      if (Number.isNaN(custoCheck) || custoCheck < 0) {
        toast.warning("Informe um custo unitário válido (maior ou igual a zero).");
        return;
      }
    }

    if (!isEntrada && !produto.permitir_saldo_negativo && saldoAtual - qtdNum < 0) {
      toast.warning("Estoque insuficiente para esta saída!");
      return;
    }

    setIsSubmitting(true);

    try {
      const delta = isEntrada ? Math.abs(qtdNum) : -Math.abs(qtdNum);
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = gerarNovaChave(produto.id);
      }

      const { error: ledgerError } = await supabase.rpc(
        "registrar_evento_estoque",
        {
          p_produto_id: produto.id,
          p_delta: delta,
          p_origem_tipo: mapearOrigemTipo(),
          p_origem_id: null,
          p_deposito_id: depositoId || produto.deposito_id || null,
          p_idempotency_key: idempotencyKeyRef.current,
          p_observacao: observacao?.trim() || null,
        }
      );

      if (ledgerError && !String(ledgerError.message || "").toLowerCase().includes("duplicate")) {
        throw new Error(ledgerError.message);
      }

      // Calcula Custo Médio Ponderado na entrada quando o custo unitário é informado
      if (isEntrada && custoUnitario !== "") {
        const custoNum = parseFloat(custoUnitario);
        if (!Number.isNaN(custoNum) && custoNum >= 0) {
          const saldoBase = Math.max(0, saldoAtual);
          const novoTotalQtd = saldoBase + qtdNum;
          const novoCustoMedio =
            novoTotalQtd > 0
              ? Number(
                  (((saldoBase * Math.max(0, custoMedioAtual)) + (qtdNum * custoNum)) / novoTotalQtd).toFixed(4)
                )
              : custoNum;

          const { error: custoError } = await supabase
            .from("produtos")
            .update({ custo_medio: novoCustoMedio })
            .eq("id", produto.id);

          if (custoError) {
            console.error("Aviso: falha ao atualizar custo_medio:", custoError);
          }
        }
      }

      idempotencyKeyRef.current = "";
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      console.error(err);
      toast.error(`Erro ao salvar movimentação: ${err.message}`);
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
            disabled={isSubmitting}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 font-bold text-xl disabled:opacity-40"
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
                onChange={(e) => {
                  setTipo(e.target.value);
                  idempotencyKeyRef.current = gerarNovaChave(produto.id);
                }}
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
                min="0"
                step="0.001"
                value={quantidade}
                onChange={(e) => {
                  setQuantidade(e.target.value);
                  idempotencyKeyRef.current = gerarNovaChave(produto.id);
                }}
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
                min="0"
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