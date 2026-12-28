import { supabase } from '@/supabaseClient';

const parseMateriais = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

export async function cancelarOrdensVinculadasVenda(vendaId) {
  if (!vendaId) return { totalCanceladas: 0 };

  const { data: ordens, error: erroBusca } = await supabase
    .from('producao')
    .select('id, status, materiais_utilizados')
    .eq('venda_id', vendaId);

  if (erroBusca) {
    throw new Error(`Erro ao buscar O.S vinculadas: ${erroBusca.message}`);
  }

  const ativas = (ordens || []).filter(
    (os) => String(os.status || '').trim().toLowerCase() !== 'cancelada'
  );
  if (ativas.length === 0) return { totalCanceladas: 0 };

  for (const os of ativas) {
    const materiais = parseMateriais(os.materiais_utilizados).filter(
      (item) => item?.produto_id && Number(item?.qtd) > 0
    );

    for (let idx = 0; idx < materiais.length; idx += 1) {
      const item = materiais[idx];
      const itemKey = item.id ?? `${item.produto_id}_${idx}`;
      const { error: erroLedger } = await supabase.rpc('registrar_evento_estoque', {
        p_produto_id: item.produto_id,
        p_delta: Math.abs(Number(item.qtd)),
        p_origem_tipo: 'ESTORNO_PRODUCAO',
        p_origem_id: String(os.id),
        p_deposito_id: null,
        p_idempotency_key: `os:${os.id}:item:${itemKey}:estorno`,
        p_observacao: `Estorno por cancelamento da venda #${vendaId} (O.S #${os.id})`,
      });

      if (erroLedger && !String(erroLedger.message || '').toLowerCase().includes('duplicate')) {
        throw new Error(`Erro ao estornar material da O.S #${os.id}: ${erroLedger.message}`);
      }
    }

    const { error: erroUpdate } = await supabase
      .from('producao')
      .update({ status: 'Cancelada' })
      .eq('id', os.id);

    if (erroUpdate) {
      throw new Error(`Erro ao cancelar O.S #${os.id}: ${erroUpdate.message}`);
    }
  }

  return { totalCanceladas: ativas.length };
}