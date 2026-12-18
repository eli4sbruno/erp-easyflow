import React, { useState, useEffect } from "react";
import { supabase } from "@/supabaseClient";
import { registrarMovimentacao } from "@/services/estoqueService";

const TIPOS_ENTRADA = [
  { value: "COMPRA_FORNECEDOR", label: "Compra de fornecedor" },
  { value: "DEVOLUCAO_CLIENTE", label: "Devolução de cliente" },
  { value: "PRODUCAO_FINALIZADA", label: "Produção finalizada" },
  { value: "TRANSFERENCIA_RECEBIDA", label: "Transferência recebida" },
  { value: "AJUSTE_POSITIVO", label: "Ajuste positivo" },
  { value: "ENTRADA_MANUAL", label: "Entrada manual" },
];

const TIPOS_SAIDA = [
  { value: "VENDA_REALIZADA", label: "Venda realizada" },
  { value: "CONSUMO_PRODUCAO", label: "Consumo na produção" },
  { value: "PERDA_AVARIA", label: "Perda ou avaria" },
  { value: "DEVOLUCAO_FORNECEDOR", label: "Devolução ao fornecedor" },
  { value: "TRANSFERENCIA_ENVIADA", label: "Transferência enviada" },
  { value: "USO_INTERNO", label: "Uso interno" },
  { value: "AJUSTE_NEGATIVO", label: "Ajuste negativo" },
  { value: "BAIXA_MANUAL_AUTORIZADA", label: "Baixa manual autorizada" },
];

const formatMoeda = (v) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(v || 0)
  );

export function EntradaSaidaForm({ modo = "entrada", produtos = [], onSucesso }) {
  const isEntrada = modo === "entrada";

  // Estados comuns
  const [produtoId, setProdutoId] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [responsavel, setResponsavel] = useState("Elias Bruno");
  const [observacao, setObservacao] = useState("");

  // Estados de Entrada
  const [tipoEntrada, setTipoEntrada] = useState("COMPRA_FORNECEDOR");
  const [numeroDocumento, setNumeroDocumento] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [fornecedor, setFornecedor] = useState("");
  const [dataRecebimento, setDataRecebimento] = useState(
    () => new Date().toISOString().split("T")[0]
  );
  const [quantidadeEsperada, setQuantidadeEsperada] = useState("");
  const [custoUnitario, setCustoUnitario] = useState("");
  const [anexoArquivo, setAnexoArquivo] = useState(null);

  // Estados de Saída
  const [tipoSaida, setTipoSaida] = useState("VENDA_REALIZADA");
  const [documentoRelacionado, setDocumentoRelacionado] = useState("");
  const [destino, setDestino] = useState("");

  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  const produtosFisicos = produtos.filter(
    (p) =>
      String(p.categoria || "").trim().toLowerCase() !== "serviço" &&
      String(p.categoria || "").trim().toLowerCase() !== "servico"
  );

  const produtoSelecionado = produtosFisicos.find((p) => p.id === produtoId);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const email = data?.user?.email;
      if (email) setResponsavel(email);
    });
  }, []);

  const handleSelecionarProduto = (id) => {
    setProdutoId(id);
    const prod = produtosFisicos.find((p) => p.id === id);
    if (prod && isEntrada) {
      if (prod.fornecedor_principal && !fornecedor) {
        setFornecedor(prod.fornecedor_principal);
      }
      if (prod.custo_medio && !custoUnitario) {
        setCustoUnitario(String(prod.custo_medio));
      }
    }
  };

  const qtdNum = parseFloat(quantidade) || 0;
  const qtdEsperadaNum = parseFloat(quantidadeEsperada);
  const custoUnitNum = parseFloat(custoUnitario) || 0;
  const custoTotalCalculado = qtdNum * custoUnitNum;

  const temDivergenciaConferencia =
    isEntrada &&
    quantidadeEsperada !== "" &&
    !Number.isNaN(qtdEsperadaNum) &&
    qtdNum > 0 &&
    qtdNum !== qtdEsperadaNum;

  const diferencaConferencia = qtdNum - (qtdEsperadaNum || 0);

  async function uploadAnexoSeHouver(prodId) {
    if (!anexoArquivo) return null;
    const ext = anexoArquivo.name.split(".").pop();
    const caminho = `entradas/${prodId}/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("comprovantes-estoque")
      .upload(caminho, anexoArquivo, { upsert: false });

    if (uploadError) {
      console.warn("Aviso no upload do anexo:", uploadError.message);
      return null;
    }

    const { data } = supabase.storage
      .from("comprovantes-estoque")
      .getPublicUrl(caminho);

    return data?.publicUrl || null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");

    if (!produtoId) {
      setErro("Selecione um produto.");
      return;
    }

    if (!quantidade || Number.isNaN(qtdNum) || qtdNum <= 0) {
      setErro("Informe uma quantidade válida maior que zero.");
      return;
    }

    const saldoAtual = Number(produtoSelecionado?.quantidade_atual || 0);
    if (
      !isEntrada &&
      produtoSelecionado &&
      !produtoSelecionado.permitir_saldo_negativo &&
      saldoAtual - qtdNum < 0
    ) {
      setErro(
        `Estoque insuficiente para esta saída. Saldo atual: ${saldoAtual} ${
          produtoSelecionado.unidade_medida || "UN"
        }.`
      );
      return;
    }

    setSalvando(true);

    try {
      const dataHoraRegistro = new Date().toISOString();
      const anexoUrl = isEntrada ? await uploadAnexoSeHouver(produtoId) : null;

      const partesObs = [];

      if (isEntrada) {
        const labelTipo =
          TIPOS_ENTRADA.find((t) => t.value === tipoEntrada)?.label || tipoEntrada;
        partesObs.push(`[${labelTipo}]`);
        if (numeroDocumento.trim()) partesObs.push(`Doc: ${numeroDocumento.trim()}`);
        if (notaFiscal.trim()) partesObs.push(`NF: ${notaFiscal.trim()}`);
        if (fornecedor.trim()) partesObs.push(`Forn: ${fornecedor.trim()}`);
        if (temDivergenciaConferencia) {
          partesObs.push(
            `Conferência: esperado ${qtdEsperadaNum}, recebido ${qtdNum} (${
              diferencaConferencia > 0 ? `+${diferencaConferencia}` : diferencaConferencia
            })`
          );
        }
      } else {
        const labelTipoSaida =
          TIPOS_SAIDA.find((t) => t.value === tipoSaida)?.label || tipoSaida;
        partesObs.push(`[${labelTipoSaida}]`);
        if (documentoRelacionado.trim()) {
          partesObs.push(`Doc: ${documentoRelacionado.trim()}`);
        }
        if (destino.trim()) {
          partesObs.push(`Destino: ${destino.trim()}`);
        }
        if (responsavel.trim()) {
          partesObs.push(`Resp: ${responsavel.trim()}`);
        }
      }

      if (observacao.trim()) partesObs.push(observacao.trim());

      const observacaoConsolidada = partesObs.join(" • ");
      const origemTipoBanco = isEntrada ? "AJUSTE_ENTRADA" : "AJUSTE_SAIDA";
      const origemTipoFinal = isEntrada ? tipoEntrada : tipoSaida;
      const origemIdFinal = isEntrada
        ? numeroDocumento.trim() || notaFiscal.trim() || null
        : documentoRelacionado.trim() || null;

      await registrarMovimentacao({
        produto_id: produtoId,
        tipo_movimentacao: isEntrada ? "ENTRADA" : "SAIDA",
        origem_tipo: origemTipoBanco,
        origem_id: origemIdFinal,
        quantidade: qtdNum,
        custo_unitario: isEntrada && custoUnitario !== "" ? custoUnitNum : null,
        observacao: observacaoConsolidada || null,
      });

      // Enriquecer o registro recém-criado no ledger com os metadados de rastreabilidade
      const { data: ultimoEvento } = await supabase
        .from("estoque_ledger")
        .select("id")
        .eq("produto_id", produtoId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (ultimoEvento?.id) {
        const updatePayload = isEntrada
          ? {
              origem_tipo: origemTipoFinal,
              origem_id: origemIdFinal,
              numero_documento: numeroDocumento.trim() || null,
              documento_relacionado: origemIdFinal,
              nota_fiscal: notaFiscal.trim() || null,
              fornecedor: fornecedor.trim() || null,
              data_recebimento: dataRecebimento || null,
              custo_unitario: custoUnitario !== "" ? custoUnitNum : null,
              custo_total: custoUnitario !== "" ? custoTotalCalculado : null,
              quantidade_esperada:
                quantidadeEsperada !== "" && !Number.isNaN(qtdEsperadaNum)
                  ? qtdEsperadaNum
                  : null,
              responsavel_nome: responsavel.trim() || null,
              anexo_url: anexoUrl,
            }
          : {
              origem_tipo: origemTipoFinal,
              origem_id: origemIdFinal,
              documento_relacionado: origemIdFinal,
              destino: destino.trim() || null,
              responsavel_nome: responsavel.trim() || null,
            };

        await supabase
          .from("estoque_ledger")
          .update(updatePayload)
          .eq("id", ultimoEvento.id);
      }

      // Reset dos campos
      setProdutoId("");
      setNumeroDocumento("");
      setNotaFiscal("");
      setFornecedor("");
      setQuantidadeEsperada("");
      setQuantidade("");
      setCustoUnitario("");
      setDocumentoRelacionado("");
      setDestino("");
      setObservacao("");
      setAnexoArquivo(null);

      onSucesso?.({
        tipo: isEntrada ? "entrada" : "saida",
        origem_tipo: origemTipoFinal,
        data_hora: dataHoraRegistro,
      });
    } catch (err) {
      setErro(err.message || "Não foi possível registrar a movimentação.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5"
    >
      <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-bold text-[#0F4C81]">
            {isEntrada ? "Registrar Entrada de Estoque" : "Registrar Saída de Estoque"}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isEntrada
              ? "Classifique a origem, confira as quantidades e atualize o custo médio."
              : "Registra baixa no ledger com documento, destino, responsável e validação de saldo."}
          </p>
        </div>

        {isEntrada && custoTotalCalculado > 0 && (
          <div className="bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 rounded-lg text-right">
            <span className="block text-[10px] font-bold uppercase text-emerald-700">
              Custo Total da Entrada
            </span>
            <span className="text-base font-bold text-[#1B9C85]">
              {formatMoeda(custoTotalCalculado)}
            </span>
          </div>
        )}
      </div>

      {erro && (
        <div className="p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg">
          {erro}
        </div>
      )}

      {/* Linha 1: Tipo de Movimentação + Produto */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            {isEntrada ? "Tipo de Entrada *" : "Tipo de Saída *"}
          </label>
          {isEntrada ? (
            <select
              value={tipoEntrada}
              onChange={(e) => setTipoEntrada(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white font-semibold text-[#0F4C81] focus:outline-none focus:border-[#0F4C81]"
            >
              {TIPOS_ENTRADA.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={tipoSaida}
              onChange={(e) => setTipoSaida(e.target.value)}
              className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white font-semibold text-orange-600 focus:outline-none focus:border-orange-500"
            >
              {TIPOS_SAIDA.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">
            Produto *
          </label>
          <select
            value={produtoId}
            onChange={(e) => handleSelecionarProduto(e.target.value)}
            required
            className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white focus:outline-none focus:border-[#0F4C81]"
          >
            <option value="">Selecione o produto</option>
            {produtosFisicos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo_interno ? `[${p.codigo_interno}] ` : ""}
                {p.nome} — Saldo: {Number(p.quantidade_atual || 0)}{" "}
                {p.unidade_medida || "UN"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Campos específicos de Entrada */}
      {isEntrada ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nº do Documento / Pedido
              </label>
              <input
                type="text"
                placeholder="Ex: OC-0042"
                value={numeroDocumento}
                onChange={(e) => setNumeroDocumento(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-mono focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Nota Fiscal (NF-e)
              </label>
              <input
                type="text"
                placeholder="Ex: 001.234"
                value={notaFiscal}
                onChange={(e) => setNotaFiscal(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-mono focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Fornecedor
              </label>
              <input
                type="text"
                placeholder="Nome do fornecedor"
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Data de Recebimento
              </label>
              <input
                type="date"
                value={dataRecebimento}
                onChange={(e) => setDataRecebimento(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Qtd. Esperada (Conferência)
              </label>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="Opcional"
                value={quantidadeEsperada}
                onChange={(e) => setQuantidadeEsperada(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Quantidade Recebida *{" "}
                {produtoSelecionado?.unidade_medida
                  ? `(${produtoSelecionado.unidade_medida})`
                  : ""}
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

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Custo Unitário (R$)
              </label>
              <input
                type="number"
                step="0.0001"
                min="0"
                placeholder="0,00"
                value={custoUnitario}
                onChange={(e) => setCustoUnitario(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Custo Total (R$)
              </label>
              <input
                type="text"
                readOnly
                value={formatMoeda(custoTotalCalculado)}
                className="w-full border border-slate-200 bg-slate-50 rounded-lg p-2.5 text-sm font-bold text-slate-700 cursor-default"
              />
            </div>
          </div>

          {temDivergenciaConferencia && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              <strong>Divergência na conferência:</strong> esperado{" "}
              <strong>{qtdEsperadaNum}</strong>, recebido{" "}
              <strong>{qtdNum}</strong> (
              {diferencaConferencia > 0
                ? `sobra de +${diferencaConferencia}`
                : `falta / entrada parcial de ${diferencaConferencia}`}
              ).
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Responsável pelo Lançamento
              </label>
              <input
                type="text"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-slate-50 focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Anexo (NF / Comprovante)
              </label>
              <input
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setAnexoArquivo(e.target.files?.[0] || null)}
                className="w-full border border-slate-300 rounded-lg p-2 text-xs text-slate-600 file:mr-3 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-[#0F4C81] hover:file:bg-slate-200"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Observações
              </label>
              <input
                type="text"
                placeholder="Detalhes do recebimento, lote, avarias..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Campos específicos de Saída */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Quantidade *{""}
                {produtoSelecionado?.unidade_medida
                  ? `(${produtoSelecionado.unidade_medida})`
                  : ""}
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                placeholder="0"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                required
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-bold focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Documento Relacionado
              </label>
              <input
                type="text"
                placeholder="Ex: Pedido #000898, O.S #12, NF"
                value={documentoRelacionado}
                onChange={(e) => setDocumentoRelacionado(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-mono focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Destino
              </label>
              <input
                type="text"
                placeholder="Ex: Cliente, Produção, Setor Interno, Fornecedor"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Responsável
              </label>
              <input
                type="text"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-slate-50 focus:outline-none focus:border-orange-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Observações
              </label>
              <input
                type="text"
                placeholder="Motivo detalhado, autorização, avaria..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>
        </>
      )}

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
