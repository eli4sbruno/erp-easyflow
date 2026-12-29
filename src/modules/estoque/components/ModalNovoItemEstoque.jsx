import React, { useState, useEffect } from "react";
import { supabase } from "@/supabaseClient";
import Modal from "@/components/modals/Modal";
import { toast } from "@/services/feedback";

export default function ModalNovoItemEstoque({ isOpen, onClose, onSuccess, itemParaEditar }) {
  // Identificação
  const [codigoInterno, setCodigoInterno] = useState("");
  const [sku, setSku] = useState("");
  const [codigoBarras, setCodigoBarras] = useState("");
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");

  // Classificação & Origem
  const [categoria, setCategoria] = useState("Matéria-Prima");
  const [subcategoria, setSubcategoria] = useState("");
  const [unidade, setUnidade] = useState("UN");
  const [marca, setMarca] = useState("");
  const [fornecedorPrincipal, setFornecedorPrincipal] = useState("");

  // Valores
  const [custoMedio, setCustoMedio] = useState("");
  const [precoVenda, setPrecoVenda] = useState("");

  // Estoque & Localização
  const [quantidade, setQuantidade] = useState("");
  const [estoqueMinimo, setEstoqueMinimo] = useState("");
  const [estoqueMaximo, setEstoqueMaximo] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [ativo, setAtivo] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Cálculo de margem em tempo real
  const custoNum = parseFloat(custoMedio) || 0;
  const vendaNum = parseFloat(precoVenda) || 0;
  const lucroRS = vendaNum - custoNum;
  const margemPerc = vendaNum > 0 ? (lucroRS / vendaNum) * 100 : 0;

  let corLucro = "text-slate-400";
  if (vendaNum > 0 && lucroRS > 0) corLucro = "text-[#1B9C85]";
  if (vendaNum > 0 && lucroRS < 0) corLucro = "text-[#E74C3C]";
  if (vendaNum > 0 && lucroRS === 0) corLucro = "text-amber-500";

  const formatMoedaMini = (v) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

  useEffect(() => {
    if (!isOpen) return;

    if (itemParaEditar) {
      setCodigoInterno(itemParaEditar.codigo_interno || "");
      setSku(itemParaEditar.sku || "");
      setCodigoBarras(itemParaEditar.codigo_barras || "");
      setNome(itemParaEditar.nome || "");
      setDescricao(itemParaEditar.descricao || "");
      setCategoria(itemParaEditar.categoria || "Matéria-Prima");
      setSubcategoria(itemParaEditar.subcategoria || "");
      setUnidade((itemParaEditar.unidade_medida || "UN").toUpperCase());
      setMarca(itemParaEditar.marca || "");
      setFornecedorPrincipal(itemParaEditar.fornecedor_principal || "");
      setCustoMedio(itemParaEditar.custo_medio ?? "");
      setPrecoVenda(itemParaEditar.preco_venda ?? "");
      setQuantidade(itemParaEditar.quantidade_atual ?? "");
      setEstoqueMinimo(itemParaEditar.estoque_minimo ?? "");
      setEstoqueMaximo(itemParaEditar.estoque_maximo ?? "");
      setLocalizacao(itemParaEditar.localizacao || "");
      setAtivo(itemParaEditar.ativo !== false);
    } else {
      setCodigoInterno("");
      setSku("");
      setCodigoBarras("");
      setNome("");
      setDescricao("");
      setCategoria("Matéria-Prima");
      setSubcategoria("");
      setUnidade("UN");
      setMarca("");
      setFornecedorPrincipal("");
      setCustoMedio("");
      setPrecoVenda("");
      setQuantidade("");
      setEstoqueMinimo("");
      setEstoqueMaximo("");
      setLocalizacao("");
      setAtivo(true);
    }
    setIsSubmitting(false);
  }, [isOpen, itemParaEditar]);

  const handleSalvarItem = async () => {
    if (isSubmitting) return;
    const isServico = categoria === "Serviço";

    if (!nome.trim()) {
      toast.warning("Informe o nome do produto ou serviço.");
      return;
    }

    if (!isServico && ((!itemParaEditar && quantidade === "") || estoqueMinimo === "")) {
      toast.warning("Preencha o estoque inicial e o estoque mínimo.");
      return;
    }

    const custoNum = custoMedio !== "" ? parseFloat(custoMedio) : 0;
    const precoNum = precoVenda !== "" ? parseFloat(precoVenda) : 0;
    const estMinNum = isServico ? 0 : parseFloat(estoqueMinimo);
    const estMaxNum = isServico || estoqueMaximo === "" ? null : parseFloat(estoqueMaximo);
    const qtdInicial = !itemParaEditar && !isServico ? parseFloat(quantidade) : 0;

    if (!Number.isFinite(custoNum) || custoNum < 0) {
      toast.warning("Informe um custo médio válido (maior ou igual a zero).");
      return;
    }
    if (!Number.isFinite(precoNum) || precoNum < 0) {
      toast.warning("Informe um preço de venda válido (maior ou igual a zero).");
      return;
    }
    if (!isServico && (!Number.isFinite(estMinNum) || estMinNum < 0)) {
      toast.warning("Informe um estoque mínimo válido (maior ou igual a zero).");
      return;
    }
    if (estMaxNum !== null && (!Number.isFinite(estMaxNum) || estMaxNum < 0)) {
      toast.warning("Informe um estoque máximo válido (maior ou igual a zero).");
      return;
    }
    if (!itemParaEditar && !isServico && (!Number.isFinite(qtdInicial) || qtdInicial < 0)) {
      toast.warning("Informe uma quantidade inicial válida (maior ou igual a zero).");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        codigo_interno: codigoInterno.trim() || null,
        sku: sku.trim() || null,
        codigo_barras: isServico ? null : codigoBarras.trim() || null,
        nome: nome.trim(),
        descricao: descricao.trim() || null,
        categoria,
        subcategoria: subcategoria.trim() || null,
        unidade_medida: isServico ? "UN" : unidade,
        marca: isServico ? null : marca.trim() || null,
        fornecedor_principal: isServico ? null : fornecedorPrincipal.trim() || null,
        custo_medio: custoNum,
        preco_venda: precoNum,
        estoque_minimo: estMinNum,
        estoque_maximo: estMaxNum,
        localizacao: isServico ? null : localizacao.trim() || null,
        ativo,
      };

      if (!itemParaEditar) {
        payload.quantidade_atual = 0;
      }

      let error, data;

      if (itemParaEditar) {
        // Se o item foi inativado pelo modal de edição e ainda tem saldo, zera no ledger
        const estavaAtivo = itemParaEditar.ativo !== false;
        const saldoAnterior = Number(itemParaEditar.quantidade_atual || 0);
        if (estavaAtivo && ativo === false && !isServico && saldoAnterior !== 0) {
          const { error: ledgerInatErr } = await supabase.rpc("registrar_evento_estoque", {
            p_produto_id: itemParaEditar.id,
            p_delta: -saldoAnterior,
            p_origem_tipo: "INATIVACAO",
            p_origem_id: null,
            p_deposito_id: null,
            p_idempotency_key: `inativacao:${itemParaEditar.id}:${Date.now()}`,
            p_observacao: "Zeramento de estoque (Item Inativado na Edição)",
          });
          if (ledgerInatErr) {
            toast.error(`Erro ao zerar estoque no ledger antes de inativar: ${ledgerInatErr.message}`);
            return;
          }
        }

        const response = await supabase
          .from("produtos")
          .update(payload)
          .eq("id", itemParaEditar.id)
          .select()
          .single();
        error = response.error;
        data = response.data;
      } else {
        const response = await supabase
          .from("produtos")
          .insert([payload])
          .select()
          .single();
        error = response.error;
        data = response.data;

        // Registra saldo inicial diretamente no Ledger
        if (!error && !isServico && qtdInicial > 0) {
          const { error: ledgerError } = await supabase.rpc("registrar_evento_estoque", {
            p_produto_id: data.id,
            p_delta: Math.abs(qtdInicial),
            p_origem_tipo: "AJUSTE_ENTRADA",
            p_origem_id: null,
            p_deposito_id: null,
            p_idempotency_key: `saldo_inicial:${data.id}`,
            p_observacao: "Saldo Inicial (Cadastro do Produto)",
          });

          if (ledgerError) {
            console.error("Erro ao gravar saldo inicial no ledger:", ledgerError);
            toast.warning(`Produto cadastrado, mas houve erro ao lançar o saldo inicial no estoque: ${ledgerError.message}`);
          }
        }
      }

      if (error) {
        console.error("Erro ao salvar no Supabase:", error);
        toast.error(`Falha ao salvar o item: ${error.message}`);
        return;
      }

      if (onSuccess) onSuccess(data);
      onClose();
    } catch (err) {
      console.error("Erro inesperado ao salvar item:", err);
      toast.error(`Erro inesperado ao salvar item: ${err.message}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isEdicao = !!itemParaEditar;
  const isServico = categoria === "Serviço";

  return (
    <Modal isOpen={isOpen}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]">
        {/* Cabeçalho */}
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-[#0F4C81]">
              {isEdicao ? "Editar Cadastro do Produto" : "Cadastro Completo de Produto"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Preencha os dados comerciais, fiscais e logísticos do item
            </p>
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

        {/* Corpo com Scroll */}
        <div className="p-6 space-y-6 overflow-y-auto custom-scrollbar flex-1">
          {/* BLOCO 1: IDENTIFICAÇÃO */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              1. Identificação do Produto
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Código Interno
                </label>
                <input
                  type="text"
                  value={codigoInterno}
                  onChange={(e) => setCodigoInterno(e.target.value)}
                  placeholder="Ex: PRD-001"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  SKU
                </label>
                <input
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="Ex: LONA-440-1M"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Código de Barras (EAN)
                </label>
                <input
                  type="text"
                  value={codigoBarras}
                  onChange={(e) => setCodigoBarras(e.target.value)}
                  placeholder="789..."
                  disabled={isServico}
                  className={`w-full border rounded-lg p-2.5 focus:outline-none font-mono text-sm ${
                    isServico
                      ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                      : "border-slate-300 focus:border-[#0F4C81]"
                  }`}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={ativo ? "ativo" : "inativo"}
                  onChange={(e) => setAtivo(e.target.value === "ativo")}
                  className={`w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none font-semibold text-sm ${
                    ativo
                      ? "bg-emerald-50/60 text-emerald-700 focus:border-emerald-500"
                      : "bg-red-50/60 text-red-600 focus:border-red-500"
                  }`}
                >
                  <option value="ativo">Ativo</option>
                  <option value="inativo">Inativo</option>
                </select>
              </div>

              <div className="md:col-span-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Nome do Produto *
                </label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Lona Brilho 440g - Bobina 1,40m"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81]"
                />
              </div>

              <div className="md:col-span-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Descrição / Detalhamento
                </label>
                <textarea
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  rows={2}
                  placeholder="Especificações técnicas, gramatura, acabamento, aplicações..."
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] resize-none text-sm"
                />
              </div>
            </div>
          </div>

          {/* BLOCO 2: CLASSIFICAÇÃO & ORIGEM */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              2. Classificação e Fornecimento
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Categoria
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] bg-white text-slate-700 text-sm"
                >
                  <option value="Matéria-Prima">Matéria-Prima</option>
                  <option value="Produto Acabado">Produto Acabado</option>
                  <option value="Revenda">Revenda</option>
                  <option value="Serviço">Serviço</option>
                  <option value="Embalagem">Embalagem</option>
                  <option value="Ferramenta">Ferramenta</option>
                  <option value="Outros">Outros</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Subcategoria
                </label>
                <input
                  type="text"
                  value={subcategoria}
                  onChange={(e) => setSubcategoria(e.target.value)}
                  placeholder="Ex: Comunicação Visual"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Unidade de Medida
                </label>
                <select
                  value={unidade}
                  onChange={(e) => setUnidade(e.target.value)}
                  disabled={isServico}
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] bg-white text-slate-700 text-sm disabled:bg-slate-100"
                >
                  <option value="UN">UN (Unidade)</option>
                  <option value="KG">KG (Quilograma)</option>
                  <option value="GR">GR (Grama)</option>
                  <option value="LT">LT (Litro)</option>
                  <option value="MT">MT (Metro)</option>
                  <option value="M2">M² (Metro Quadrado)</option>
                  <option value="CX">CX (Caixa)</option>
                  <option value="PC">PC (Peça)</option>
                  <option value="RL">RL (Rolo)</option>
                  <option value="FLS">FLS (Folhas)</option>
                  <option value="HR">HR (Hora)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Marca / Fabricante
                </label>
                <input
                  type="text"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  disabled={isServico}
                  placeholder="Ex: Imprimax / 3M"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Fornecedor Principal
                </label>
                <input
                  type="text"
                  value={fornecedorPrincipal}
                  onChange={(e) => setFornecedorPrincipal(e.target.value)}
                  disabled={isServico}
                  placeholder="Fornecedor habitual"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          {/* BLOCO 3: VALORES E ESTOQUE */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              3. Precificação, Níveis de Estoque e Localização
            </h4>

            <div className={`grid gap-4 ${isServico ? "grid-cols-1 md:grid-cols-2" : "grid-cols-2 md:grid-cols-6"}`}>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Custo Aquisição (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={custoMedio}
                  onChange={(e) => setCustoMedio(e.target.value)}
                  placeholder="0,00"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Preço de Venda (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={precoVenda}
                  onChange={(e) => setPrecoVenda(e.target.value)}
                  placeholder="0,00"
                  className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#1B9C85] font-bold text-[#1B9C85] text-sm"
                />
                {vendaNum > 0 && (
                  <div className={`mt-1 text-[11px] font-bold ${corLucro} leading-tight`}>
                    {lucroRS >= 0 ? "+" : ""}
                    {formatMoedaMini(lucroRS)} ({margemPerc.toFixed(1)}%)
                  </div>
                )}
              </div>

              {!isServico && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      {isEdicao ? "Estoque Atual" : "Estoque Inicial *"}
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      value={quantidade}
                      onChange={(e) => setQuantidade(e.target.value)}
                      disabled={isEdicao}
                      placeholder="0"
                      className={`w-full border rounded-lg p-2.5 focus:outline-none font-semibold text-sm ${
                        isEdicao
                          ? "bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed"
                          : "border-slate-300 focus:border-[#0F4C81] text-[#1B9C85]"
                      }`}
                      title={isEdicao ? "Use a opção Mover para ajustar o saldo via ledger" : ""}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Estoque Mínimo *
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      value={estoqueMinimo}
                      onChange={(e) => setEstoqueMinimo(e.target.value)}
                      placeholder="5"
                      className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#E74C3C] font-semibold text-[#E74C3C] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Estoque Máximo
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      value={estoqueMaximo}
                      onChange={(e) => setEstoqueMaximo(e.target.value)}
                      placeholder="Opcional"
                      className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Localização
                    </label>
                    <input
                      type="text"
                      value={localizacao}
                      onChange={(e) => setLocalizacao(e.target.value)}
                      placeholder="Ex: Corredor B / Prat. 2"
                      className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] text-sm"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="p-6 border-t border-slate-100 flex justify-end gap-3 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSalvarItem}
            disabled={isSubmitting}
            className="px-5 py-2 bg-[#0F4C81] text-white font-medium hover:bg-[#0c3e6a] rounded-lg shadow-sm transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Salvando..." : isEdicao ? "Salvar Alterações" : "Cadastrar Produto"}
          </button>
        </div>
      </div>
    </Modal>
  );
}