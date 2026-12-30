import React, { useState, useEffect } from 'react';
import { supabase } from '@/supabaseClient';
import Modal from '@/components/modals/Modal';
import { toast } from '@/services/feedback';
import { dataLocalISO } from '@/services/exportUtils';

const parseMoedaInput = (valor) => {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;
  const limpo = String(valor ?? '').trim().replace(/^R\$\s*/i, '');
  if (!limpo) return NaN;
  if (limpo.includes(',')) {
    return Number(limpo.replace(/\./g, '').replace(',', '.'));
  }
  return Number(limpo);
};

export default function ModalEditarTransacao({ isOpen, transacao, onClose, onSuccess }) {
  const [tipo, setTipo] = useState('receita');
  const [cliente, setCliente] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valorStr, setValorStr] = useState('');
  const [dataVencimento, setDataVencimento] = useState(dataLocalISO());
  const [categoria, setCategoria] = useState('');
  const [centroCusto, setCentroCusto] = useState('');
  const [formaPagamento, setFormaPagamento] = useState('');
  const [status, setStatus] = useState('Pendente');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!isOpen || !transacao) return;
    setTipo(transacao.tipo || 'receita');
    setCliente(transacao.cliente || '');
    setDescricao(transacao.descricao || '');
    setValorStr(
      transacao.valor != null ? Number(transacao.valor).toFixed(2).replace('.', ',') : '0,00'
    );
    setDataVencimento(
      transacao.data_vencimento ? String(transacao.data_vencimento).slice(0, 10) : dataLocalISO()
    );
    setCategoria(transacao.categoria || '');
    setCentroCusto(transacao.centro_custo || '');
    setFormaPagamento(transacao.forma_pagamento || '');
    setStatus(transacao.status || 'Pendente');
    setSalvando(false);
  }, [isOpen, transacao]);

  if (!isOpen || !transacao) return null;

  const handleSalvar = async (e) => {
    e.preventDefault();
    if (salvando) return;

    const valorNum = parseMoedaInput(valorStr);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      toast.warning('Informe um valor válido maior que zero.');
      return;
    }
    if (!descricao.trim()) {
      toast.warning('Informe uma descrição para o lançamento.');
      return;
    }

    setSalvando(true);
    try {
      const virouPago =
        String(status).trim().toLowerCase() === 'pago' &&
        String(transacao.status || '').trim().toLowerCase() !== 'pago';

      const payload = {
        tipo,
        cliente: cliente.trim() || null,
        descricao: descricao.trim(),
        valor: Math.round(valorNum * 100) / 100,
        data_vencimento: dataVencimento || dataLocalISO(),
        categoria: categoria.trim() || null,
        centro_custo: centroCusto.trim() || null,
        forma_pagamento: formaPagamento.trim() || null,
        status,
      };

      if (virouPago) {
        payload.data_pagamento = dataLocalISO();
      } else if (String(status).trim().toLowerCase() !== 'pago') {
        payload.data_pagamento = null;
      }

      const { error } = await supabase
        .from('transacoes')
        .update(payload)
        .eq('id', transacao.id);

      if (error) {
        toast.error(`Erro ao atualizar lançamento: ${error.message}`);
        return;
      }

      toast.success('Lançamento atualizado com sucesso!');
      if (onSuccess) await onSuccess();
      onClose();
    } catch (err) {
      toast.error(`Erro inesperado ao salvar: ${err.message}`);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} closeOnBackdrop>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 bg-[#0F4C81] text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Editar Lançamento Financeiro</h3>
            <p className="text-xs text-blue-100">Ajuste valores, vencimento, categoria ou status</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="text-white/80 hover:text-white text-xl font-bold px-2"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSalvar} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                disabled={!!transacao.venda_id}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white disabled:bg-slate-100 focus:outline-none focus:border-[#0F4C81]"
              >
                <option value="receita">Receita (Entrada)</option>
                <option value="despesa">Despesa (Saída)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:border-[#0F4C81]"
              >
                <option value="Pendente">Pendente</option>
                <option value="Pago">Pago</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Cliente / Fornecedor</label>
            <input
              type="text"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Descrição *</label>
            <input
              type="text"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Valor (R$) *</label>
              <input
                type="text"
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Vencimento *</label>
              <input
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Categoria</label>
              <input
                type="text"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Centro de Custo</label>
              <input
                type="text"
                value={centroCusto}
                onChange={(e) => setCentroCusto(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Forma Pgto</label>
              <input
                type="text"
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="px-5 py-2 rounded-lg text-sm font-bold text-white bg-[#0F4C81] hover:bg-[#0a3863] transition-colors disabled:opacity-60"
            >
              {salvando ? 'Salvando...' : 'Salvar Alterações'}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
