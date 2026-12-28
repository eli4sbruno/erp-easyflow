import { supabase } from "@/supabaseClient";

function normalizarTipoMovimentacao(tipo) {
  const limpo = String(tipo || "").trim().toUpperCase();

  if (limpo === "ENTRADA" || limpo === "AJUSTE_ENTRADA") return "ENTRADA";
  if (limpo === "SAIDA") return "SAIDA";
  if (limpo === "AJUSTE_SAIDA" || limpo === "AJUSTE_INVENTARIO" || limpo === "PERDA") {
    return "AJUSTE_SAIDA";
  }

  return limpo;
}

// 1. Listar produtos ativos com saldo atual e custo médio
export async function buscarProdutosEstoque() {
  const { data, error } = await supabase
    .from("produtos")
    .select("*")
    .eq("ativo", true)
    .order("nome", { ascending: true });

  if (error) throw error;
  return data || [];
}

// 2. Registrar entrada, saída ou ajuste (a trigger no banco atualiza quantidade_atual e custo_medio)
export async function registrarMovimentacao({
  produto_id,
  tipo,
  tipo_movimentacao,
  quantidade,
  custo_unitario = null,
  motivo = "",
  observacao = "",
}) {
  const tipoFinal = normalizarTipoMovimentacao(tipo_movimentacao || tipo);
  const qtdNum = Number(quantidade);
  const obsFinal = (observacao || motivo || "").trim() || null;
  const custoNum =
    custo_unitario !== null && custo_unitario !== "" && !Number.isNaN(Number(custo_unitario))
      ? Number(custo_unitario)
      : null;

  if (!produto_id) {
    throw new Error("Produto não informado para a movimentação.");
  }

  if (!["ENTRADA", "SAIDA", "AJUSTE_SAIDA"].includes(tipoFinal)) {
    throw new Error("Tipo de movimentação inválido.");
  }

  if (!qtdNum || Number.isNaN(qtdNum) || qtdNum <= 0) {
    throw new Error("Informe uma quantidade válida maior que zero.");
  }

  if (custoNum !== null && custoNum < 0) {
    throw new Error("Informe um custo unitário maior ou igual a zero.");
  }

  const payload = {
    produto_id,
    tipo_movimentacao: tipoFinal,
    quantidade: qtdNum,
    observacao: obsFinal,
  };

  if (custoNum !== null && custoNum >= 0) {
    payload.custo_unitario = custoNum;
  }

  const { data, error } = await supabase
    .from("movimentacoes_estoque")
    .insert([payload])
    .select()
    .single();

  if (error) throw error;
  return data;
}

// 3. Buscar histórico de movimentações (geral ou filtrado por produto)
export async function buscarMovimentacoes({ produtoId = null, tipo = null, limit = 150 } = {}) {
  let query = supabase
    .from("movimentacoes_estoque")
    .select(`
      id,
      produto_id,
      tipo_movimentacao,
      quantidade,
      custo_unitario,
      observacao,
      data_movimentacao,
      produtos (
        id,
        nome,
        categoria,
        unidade_medida
      )
    `)
    .order("data_movimentacao", { ascending: false })
    .limit(limit);

  if (produtoId) {
    query = query.eq("produto_id", produtoId);
  }

  if (tipo) {
    query = query.eq("tipo_movimentacao", normalizarTipoMovimentacao(tipo));
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

// 4. Consultar a VIEW vw_reposicao_estoque
export async function buscarItensReposicao() {
  const { data, error } = await supabase
    .from("vw_reposicao_estoque")
    .select(`
      produto_id,
      nome,
      categoria,
      unidade_medida,
      quantidade_atual,
      estoque_minimo,
      custo_medio,
      quantidade_sugerida,
      status_reposicao
    `)
    .order("status_reposicao", { ascending: true })
    .order("nome", { ascending: true });

  if (error) throw error;
  return data || [];
}