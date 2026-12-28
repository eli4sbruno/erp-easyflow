import React, { useState, useEffect, useCallback } from "react";
import { supabase } from "@/supabaseClient";
import Modal from "@/components/modals/Modal";

const LABELS_ORIGEM = {
  COMPRA_FORNECEDOR: "Compra de fornecedor",
  DEVOLUCAO_CLIENTE: "Devolução de cliente",
  PRODUCAO_INTERNA: "Produção interna",
  AJUSTE_POSITIVO: "Ajuste positivo",
  AJUSTE_ENTRADA: "Entrada Manual",
  BONIFICACAO: "Bonificação",
  TRANSFERENCIA_ENTRADA: "Transferência (entrada)",
  VENDA: "Venda",
  VENDA_REALIZADA: "Venda realizada",
  ESTORNO_VENDA: "Estorno de Venda",
  CONSUMO_PRODUCAO: "Consumo na produção",
  PRODUCAO: "Consumo em O.S",
  ESTORNO_PRODUCAO: "Estorno de O.S",
  PRODUCAO_CONSUMO: "Consumo em O.S",
  PRODUCAO_ESTORNO: "Estorno de O.S",
  PERDA_AVARIA: "Perda ou avaria",
  USO_INTERNO: "Uso interno",
  AJUSTE_NEGATIVO: "Ajuste negativo",
  AJUSTE_SAIDA: "Saída Manual",
  TRANSFERENCIA_SAIDA: "Transferência (saída)",
  DEVOLUCAO_FORNECEDOR: "Devolução ao fornecedor",
  INATIVACAO: "Inativação do Item",
  INVENTARIO: "Ajuste de Inventário",
};

export default function ModalHistoricoProduto({ isOpen, onClose, produto, refreshKey = 0 }) {
  const [historico, setHistorico] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [erro, setErro] = useState("");

  const produtoId = produto?.id;

  const buscarHistorico = useCallback(async (ativoRef) => {
    if (!produtoId) return;
    setIsLoading(true);
    setErro("");

    try {
      const { data, error } = await supabase
        .from("estoque_ledger")
        .select("id, delta, origem_tipo, origem_id, observacao, created_at, depositos(nome)")
        .eq("produto_id", produtoId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

      if (!ativoRef.current) return;

      if (error) {
        console.error("Erro ao buscar extrato no Ledger:", error);
        setErro(error.message || "Erro ao carregar histórico do produto.");
      } else {
        setHistorico(data || []);
      }
    } catch (err) {
      if (!ativoRef.current) return;
      console.error("Erro inesperado ao buscar extrato no Ledger:", err);
      setErro(err?.message || "Erro de conexão ao carregar histórico.");
    } finally {
      if (ativoRef.current) setIsLoading(false);
    }
  }, [produtoId]);

  useEffect(() => {
    const ativoRef = { current: true };
    if (isOpen && produto) {
      buscarHistorico(ativoRef);
    } else {
      setHistorico([]);
      setErro("");
    }
    return () => {
      ativoRef.current = false;
    };
  }, [isOpen, produto, buscarHistorico, refreshKey]);

  if (!produto) return null;

  const formatarData = (dataString) => {
    if (!dataString) return "---";
    const data = new Date(dataString);
    return data.toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <Modal isOpen={isOpen}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl overflow-hidden animate-fade-in flex flex-col max-h-[85vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-[#0F4C81]">Extrato do Ledger de Estoque</h3>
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

        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-slate-50/50">
          {isLoading ? (
            <div className="text-center py-8 text-slate-500">Buscando eventos do ledger...</div>
          ) : erro ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 text-center">
              {erro}
            </div>
          ) : historico.length === 0 ? (
            <div className="text-center py-12 text-slate-400 flex flex-col items-center">
              <svg className="w-12 h-12 mb-3 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path>
              </svg>
              <p>Nenhum evento registrado no ledger para este item ainda.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {historico.map((mov) => {
                const deltaNum = Number(mov.delta || 0);
                const isEntrada = deltaNum > 0;
                const tituloOrigem = LABELS_ORIGEM[mov.origem_tipo] || mov.origem_tipo;

                return (
                  <div
                    key={mov.id}
                    className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          isEntrada ? "bg-green-100 text-green-600" : "bg-orange-100 text-orange-500"
                        }`}
                      >
                        {isEntrada ? (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 14l-7 7m0 0l-7-7m7 7V3"></path>
                          </svg>
                        ) : (
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 10l7-7m0 0l7 7m-7-7v18"></path>
                          </svg>
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-sm font-bold ${isEntrada ? "text-green-600" : "text-orange-500"}`}>
                            {tituloOrigem}
                          </span>
                          {mov.origem_id && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              Ref #{mov.origem_id}
                            </span>
                          )}
                          {mov.depositos?.nome && (
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-blue-50 text-[#0F4C81]">
                              {mov.depositos.nome}
                            </span>
                          )}
                          <span className="text-xs text-slate-400">• {formatarData(mov.created_at)}</span>
                        </div>
                        {mov.observacao && (
                          <p className="text-sm text-slate-600 mt-1">{mov.observacao}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`font-bold text-lg ${isEntrada ? "text-green-600" : "text-slate-800"}`}>
                        {isEntrada ? `+${deltaNum}` : deltaNum}{" "}
                        <span className="text-sm font-normal text-slate-500">{produto.unidade_medida}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 flex justify-end bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 text-slate-700 font-medium hover:bg-slate-200 rounded-lg transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </Modal>
  );
}