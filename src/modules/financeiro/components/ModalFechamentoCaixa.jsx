import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/supabaseClient';
import Modal from '@/components/modals/Modal';
import { toast } from '@/services/feedback';
import { dataLocalISO } from '@/services/exportUtils';

const formatMoeda = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

const parseMoeda = (v) => {
  const s = String(v ?? '').trim().replace(/^R\$\s*/i, '');
  if (!s) return 0;
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
  return Number.isFinite(n) ? n : 0;
};

const normalizarMetodo = (forma) => {
  const f = String(forma || '').trim().toLowerCase();
  if (f.includes('dinheiro')) return 'Dinheiro';
  if (f.includes('pix')) return 'PIX';
  if (f.includes('crédito') || f.includes('credito')) return 'Cartão de Crédito';
  if (f.includes('débito') || f.includes('debito')) return 'Cartão de Débito';
  if (f.includes('boleto')) return 'Boleto';
  return forma ? String(forma).trim() : 'Outros';
};

export default function ModalFechamentoCaixa({ isOpen, onClose, onMovimentoRegistrado }) {
  const [dataRef, setDataRef] = useState(dataLocalISO());
  const [transacoesDia, setTransacoesDia] = useState([]);
  const [carregando, setCarregando] = useState(false);

  const [fundoTrocoStr, setFundoTrocoStr] = useState('0,00');
  const [dinheiroContadoStr, setDinheiroContadoStr] = useState('');

  // Registro rápido de sangria / suprimento
  const [tipoMov, setTipoMov] = useState('sangria'); // 'sangria' | 'suprimento'
  const [valorMovStr, setValorMovStr] = useState('');
  const [obsMov, setObsMov] = useState('');
  const [salvandoMov, setSalvandoMov] = useState(false);

  const carregarMovimentosDia = useCallback(async () => {
    setCarregando(true);
    try {
      const { data, error } = await supabase
        .from('transacoes')
        .select('id, tipo, valor, status, forma_pagamento, descricao, cliente, categoria, data_pagamento, data_vencimento, created_at')
        .eq('status', 'Pago')
        .or(`data_pagamento.eq.${dataRef},and(data_pagamento.is.null,data_vencimento.eq.${dataRef})`)
        .order('created_at', { ascending: false });

      if (error) {
        toast.error(`Erro ao carregar movimentações do caixa: ${error.message}`);
        return;
      }
      setTransacoesDia(data || []);
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setCarregando(false);
    }
  }, [dataRef]);

  useEffect(() => {
    if (isOpen) {
      carregarMovimentosDia();
    }
  }, [isOpen, carregarMovimentosDia]);

  const resumo = useMemo(() => {
    const porMetodo = {};
    let totalEntradas = 0;
    let totalSaidas = 0;
    let totalDinheiroLiquido = 0;

    for (const t of transacoesDia) {
      const val = Number(t.valor || 0);
      const metodo = normalizarMetodo(t.forma_pagamento);
      if (!porMetodo[metodo]) porMetodo[metodo] = { entradas: 0, saidas: 0 };

      if (t.tipo === 'despesa') {
        totalSaidas += val;
        porMetodo[metodo].saidas += val;
        if (metodo === 'Dinheiro') totalDinheiroLiquido -= val;
      } else {
        totalEntradas += val;
        porMetodo[metodo].entradas += val;
        if (metodo === 'Dinheiro') totalDinheiroLiquido += val;
      }
    }

    const fundoTroco = Math.max(0, parseMoeda(fundoTrocoStr));
    const esperadoGaveta = fundoTroco + totalDinheiroLiquido;
    const temContagem = String(dinheiroContadoStr).trim() !== '';
    const contado = temContagem ? parseMoeda(dinheiroContadoStr) : null;
    const diferenca = temContagem ? contado - esperadoGaveta : null;

    return {
      porMetodo: Object.entries(porMetodo).sort((a, b) => (b[1].entradas - b[1].saidas) - (a[1].entradas - a[1].saidas)),
      totalEntradas,
      totalSaidas,
      saldoLiquidoDia: totalEntradas - totalSaidas,
      fundoTroco,
      esperadoGaveta,
      diferenca,
    };
  }, [transacoesDia, fundoTrocoStr, dinheiroContadoStr]);

  const registrarSangriaOuSuprimento = async (e) => {
    e.preventDefault();
    if (salvandoMov) return;
    const valorNum = parseMoeda(valorMovStr);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      toast.warning('Informe um valor maior que zero.');
      return;
    }

    setSalvandoMov(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error('Sessão expirada.');
        return;
      }

      const isSangria = tipoMov === 'sangria';
      const { error } = await supabase.from('transacoes').insert([
        {
          user_id: user.id,
          tipo: isSangria ? 'despesa' : 'receita',
          cliente: 'Caixa Balcão',
          descricao: `${isSangria ? 'Sangria de Caixa' : 'Suprimento de Caixa'}${obsMov.trim() ? ` — ${obsMov.trim()}` : ''}`,
          valor: Math.round(valorNum * 100) / 100,
          categoria: isSangria ? 'Sangria de Caixa' : 'Suprimento de Caixa',
          centro_custo: 'Caixa',
          forma_pagamento: 'Dinheiro',
          status: 'Pago',
          data_vencimento: dataRef,
          data_pagamento: dataRef,
        },
      ]);

      if (error) {
        toast.error(`Erro ao registrar movimentação: ${error.message}`);
        return;
      }

      toast.success(isSangria ? 'Sangria registrada no caixa!' : 'Suprimento registrado no caixa!');
      setValorMovStr('');
      setObsMov('');
      await carregarMovimentosDia();
      if (onMovimentoRegistrado) onMovimentoRegistrado();
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setSalvandoMov(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} closeOnBackdrop>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#1B263B] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-lg font-bold">Conferência e Fechamento de Caixa</h3>
            <p className="text-xs text-slate-300">Resumo diário por método de pagamento, sangrias e suprimentos</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Data do caixa"
              value={dataRef}
              onChange={(e) => setDataRef(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 border border-white/20 text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar fechamento de caixa"
              className="text-white/80 hover:text-white text-xl font-bold px-2"
            >
              &times;
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 flex-1">
          {/* KPIs do Dia */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <p className="text-xs font-semibold text-emerald-700 uppercase">Entradas Pagas</p>
              <p className="text-2xl font-black text-[#1B9C85] mt-1">{formatMoeda(resumo.totalEntradas)}</p>
            </div>
            <div className="p-4 rounded-xl bg-red-50/70 border border-red-200">
              <p className="text-xs font-semibold text-red-700 uppercase">Saídas / Sangrias</p>
              <p className="text-2xl font-black text-[#E74C3C] mt-1">{formatMoeda(resumo.totalSaidas)}</p>
            </div>
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200">
              <p className="text-xs font-semibold text-[#0F4C81] uppercase">Saldo Líquido do Dia</p>
              <p className="text-2xl font-black text-[#0F4C81] mt-1">{formatMoeda(resumo.saldoLiquidoDia)}</p>
            </div>
          </div>

          {/* Quebra por Forma de Pagamento + Conferência de Gaveta */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                Movimento por Forma de Pagamento
              </h4>
              {carregando ? (
                <p className="text-xs text-slate-500 py-4 text-center">Carregando...</p>
              ) : resumo.porMetodo.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Nenhuma movimentação paga nesta data.
                </p>
              ) : (
                <div className="space-y-2">
                  {resumo.porMetodo.map(([metodo, vals]) => (
                    <div
                      key={metodo}
                      className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    >
                      <span className="font-semibold text-slate-700">{metodo}</span>
                      <div className="text-right">
                        <span className="font-bold text-slate-800">
                          {formatMoeda(vals.entradas - vals.saidas)}
                        </span>
                        {vals.saidas > 0 && (
                          <div className="text-[11px] text-slate-500">
                            +{formatMoeda(vals.entradas)} / -{formatMoeda(vals.saidas)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Conferência de Gaveta (Dinheiro)
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fundo de Troco (R$)
                  </label>
                  <input
                    type="text"
                    value={fundoTrocoStr}
                    onChange={(e) => setFundoTrocoStr(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Contado em Gaveta (R$)
                  </label>
                  <input
                    type="text"
                    value={dinheiroContadoStr}
                    onChange={(e) => setDinheiroContadoStr(e.target.value)}
                    placeholder="Digite o valor..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Esperado em dinheiro (troco + mov.):</span>
                  <strong className="text-slate-800">{formatMoeda(resumo.esperadoGaveta)}</strong>
                </div>
                {resumo.diferenca !== null && (
                  <div className="flex justify-between pt-1.5 border-t border-slate-100 text-sm">
                    <span className="font-semibold text-slate-700">Diferença de caixa:</span>
                    <strong
                      className={
                        Math.abs(resumo.diferenca) < 0.01
                          ? 'text-[#1B9C85]'
                          : resumo.diferenca > 0
                            ? 'text-blue-700'
                            : 'text-[#E74C3C]'
                      }
                    >
                      {Math.abs(resumo.diferenca) < 0.01
                        ? 'Caixa Batido (R$ 0,00)'
                        : `${resumo.diferenca > 0 ? 'Sobra +' : 'Quebra '}${formatMoeda(resumo.diferenca)}`}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Registro Rápido de Sangria / Suprimento */}
          <form
            onSubmit={registrarSangriaOuSuprimento}
            className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Registrar Sangria ou Suprimento em Dinheiro
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={tipoMov}
                onChange={(e) => setTipoMov(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold text-slate-700 bg-white"
              >
                <option value="sangria">Sangria (Retirada)</option>
                <option value="suprimento">Suprimento (Reforço)</option>
              </select>
              <input
                type="text"
                value={valorMovStr}
                onChange={(e) => setValorMovStr(e.target.value)}
                placeholder="Valor (ex: 50,00)"
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
              <input
                type="text"
                value={obsMov}
                onChange={(e) => setObsMov(e.target.value)}
                placeholder="Motivo / observação"
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
              <button
                type="submit"
                disabled={salvandoMov}
                className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-[#0F4C81] hover:bg-[#0a3863] transition-colors disabled:opacity-60"
              >
                {salvandoMov ? 'Gravando...' : 'Registrar'}
              </button>
            </div>
          </form>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
          <span className="text-xs text-slate-500">
            {transacoesDia.length} lançamento(s) pago(s) em {dataRef.split('-').reverse().join('/')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg text-sm font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </Modal>
  );
}
