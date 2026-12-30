import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/supabaseClient';
import { toast } from '@/services/feedback';
import { usePermissoes } from '@/contexts/PermissaoContext';

const formatMoeda = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

const formatDataLocal = (valor) => {
  if (!valor) return new Date().toLocaleDateString('pt-BR');
  const limpo = String(valor).slice(0, 10);
  const [ano, mes, dia] = limpo.split('-');
  if (ano && mes && dia) return `${dia}/${mes}/${ano}`;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? '---' : d.toLocaleDateString('pt-BR');
};

const formatarRefPedido = (pedido) => {
  if (pedido?.numero_pedido != null) {
    return `#${String(pedido.numero_pedido).padStart(6, '0')}`;
  }
  if (!pedido?.id) return '---';
  return `#${String(pedido.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`;
};

export default function ImprimirOrcamento({ pedido, onClose }) {
  const { empresa: empresaCtx } = usePermissoes();
  const [empresa, setEmpresa] = useState({});
  const [itens, setItens] = useState([]);
  const [clienteInfo, setClienteInfo] = useState(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    if (!pedido) return;
    let ativo = true;
    setCarregando(true);

    const carregarDados = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();

        let queryEmpresa = supabase
          .from('configuracoes_empresa')
          .select('nome_empresa, documento, telefone, email_contato, logo_url')
          .limit(1);
        if (empresaCtx?.id) queryEmpresa = queryEmpresa.eq('empresa_id', empresaCtx.id);
        else if (user?.id) queryEmpresa = queryEmpresa.eq('user_id', user.id);

        const promessas = [
          queryEmpresa.maybeSingle(),
          supabase
            .from('itens_venda')
            .select('id, descricao, quantidade, preco_unitario')
            .eq('venda_id', pedido.id),
        ];

        if (pedido.cliente_id) {
          promessas.push(
            supabase
              .from('clientes')
              .select('nome_razao, telefone, email, cpf_cnpj, logradouro, cidade, estado')
              .eq('id', pedido.cliente_id)
              .maybeSingle()
          );
        }

        const [resEmpresa, resItens, resCliente] = await Promise.all(promessas);
        if (!ativo) return;

        setEmpresa(resEmpresa?.data || {});
        setItens(resItens?.data || []);
        setClienteInfo(resCliente?.data || null);
      } catch (err) {
        console.error('Erro ao carregar dados do orçamento:', err);
        toast.error('Erro ao carregar dados completos do orçamento.');
      } finally {
        if (ativo) setCarregando(false);
      }
    };

    carregarDados();
    return () => {
      ativo = false;
    };
  }, [pedido, empresaCtx?.id]);

  useEffect(() => {
    if (!pedido) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pedido, onClose]);

  if (!pedido || typeof document === 'undefined') return null;

  const refPedido = formatarRefPedido(pedido);
  const nomeCliente = clienteInfo?.nome_razao || pedido.clientes?.nome_razao || pedido.cliente || 'Cliente';
  const telefoneCliente = clienteInfo?.telefone || '';
  const desconto = Number(pedido.desconto || 0);
  const subtotalCalculado = itens.reduce(
    (acc, it) => acc + Number(it.quantidade || 0) * Number(it.preco_unitario || 0),
    0
  );
  const valorTotal = Number(pedido.valor_total ?? pedido.valor ?? Math.max(0, subtotalCalculado - desconto));
  const subtotal = subtotalCalculado > 0 ? subtotalCalculado : valorTotal + desconto;
  const isOrcamento = String(pedido.status || '').toLowerCase().includes('orç') ||
    String(pedido.status || '').toLowerCase().includes('orc');

  const enviarWhatsApp = () => {
    const digitos = String(telefoneCliente || '').replace(/\D/g, '');
    const linhasItens = itens.length > 0
      ? itens
          .map(
            (it) =>
              `• ${Number(it.quantidade)}x ${it.descricao} — ${formatMoeda(
                Number(it.quantidade) * Number(it.preco_unitario)
              )}`
          )
          .join('\n')
      : `• ${pedido.servico || 'Itens do pedido'}`;

    const texto = [
      `Olá ${nomeCliente}! Segue o ${isOrcamento ? 'orçamento' : 'resumo do pedido'} *${refPedido}*${empresa.nome_empresa ? ` — *${empresa.nome_empresa}*` : ''}:`,
      '',
      linhasItens,
      '',
      desconto > 0 ? `Subtotal: ${formatMoeda(subtotal)}\nDesconto: - ${formatMoeda(desconto)}` : null,
      `*Total: ${formatMoeda(valorTotal)}*`,
      pedido.condicao_pagamento ? `Condição: ${pedido.condicao_pagamento}` : null,
      '',
      'Qualquer dúvida ou ajuste, fico à disposição!',
    ]
      .filter((l) => l !== null)
      .join('\n');

    const base = digitos.length >= 10
      ? `https://wa.me/${digitos.startsWith('55') ? digitos : `55${digitos}`}`
      : 'https://wa.me/';
    window.open(`${base}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer');
  };

  const conteudo = (
    <div className="orc-print-overlay fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[99999] flex flex-col items-center p-4 sm:p-6 overflow-y-auto">
      <style>{`
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body > *:not(.orc-print-portal) {
            display: none !important;
          }
          .orc-print-portal,
          .orc-print-overlay {
            position: static !important;
            inset: auto !important;
            width: 100% !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            backdrop-filter: none !important;
            overflow: visible !important;
          }
          .orc-print-sheet {
            box-shadow: none !important;
            border: none !important;
            max-width: 100% !important;
            padding: 0 !important;
          }
          .orc-print-acoes {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
        }
      `}</style>

      {/* Barra de ações (somente tela) */}
      <div className="orc-print-acoes w-full max-w-3xl bg-white rounded-xl shadow-lg border border-slate-200 px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#0F4C81]">
          {isOrcamento ? 'Visualização de Orçamento' : 'Visualização de Pedido'} {refPedido}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={enviarWhatsApp}
            className="px-3.5 py-2 rounded-lg bg-[#1B9C85] hover:bg-[#15806c] text-white text-xs font-bold shadow-sm transition-colors"
          >
            Enviar no WhatsApp
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={carregando}
            className="px-3.5 py-2 rounded-lg bg-[#0F4C81] hover:bg-[#0a3863] text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
          >
            Imprimir / Salvar PDF
          </button>
          <button
            type="button"
            onClick={() => onClose?.()}
            className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>

      {/* Folha A4 */}
      <div className="orc-print-sheet w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 p-8 sm:p-10 text-slate-800">
        {carregando ? (
          <div className="py-20 text-center text-slate-500 text-sm">Carregando documento...</div>
        ) : (
          <>
            {/* Cabeçalho */}
            <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b-2 border-[#0F4C81] pb-6 mb-6">
              <div className="flex items-center gap-4">
                {empresa.logo_url && (
                  <img
                    src={empresa.logo_url}
                    alt="Logo da empresa"
                    className="w-24 max-h-16 object-contain"
                  />
                )}
                <div>
                  <h1 className="text-xl font-black uppercase text-[#0F4C81]">
                    {empresa.nome_empresa || 'EasyFlow'}
                  </h1>
                  {empresa.documento && (
                    <p className="text-xs text-slate-600 mt-0.5">CNPJ/CPF: {empresa.documento}</p>
                  )}
                  <p className="text-xs text-slate-600">
                    {[empresa.telefone, empresa.email_contato].filter(Boolean).join(' • ') || 'Documento Comercial'}
                  </p>
                </div>
              </div>

              <div className="sm:text-right">
                <div className="inline-block px-3.5 py-1.5 rounded-lg bg-[#0F4C81] text-white font-black text-base tracking-wide">
                  {isOrcamento ? 'ORÇAMENTO' : 'PEDIDO'} {refPedido}
                </div>
                <p className="text-xs text-slate-600 mt-2">
                  <strong>Emissão:</strong> {formatDataLocal(pedido.data || pedido.created_at)}
                </p>
                {pedido.vendedor && (
                  <p className="text-xs text-slate-600">
                    <strong>Atendente:</strong> {pedido.vendedor}
                  </p>
                )}
              </div>
            </div>

            {/* Dados do Cliente e Entrega */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Cliente
                </h2>
                <p className="text-sm font-bold text-slate-800">{nomeCliente}</p>
                {clienteInfo?.cpf_cnpj && (
                  <p className="text-xs text-slate-600 mt-0.5">Doc: {clienteInfo.cpf_cnpj}</p>
                )}
                {telefoneCliente && (
                  <p className="text-xs text-slate-600">Tel/WhatsApp: {telefoneCliente}</p>
                )}
                {clienteInfo?.email && (
                  <p className="text-xs text-slate-600">{clienteInfo.email}</p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Condições Comerciais
                </h2>
                <p className="text-xs text-slate-700">
                  <strong>Status:</strong> {pedido.status || 'Orçamento'}
                </p>
                <p className="text-xs text-slate-700 mt-0.5">
                  <strong>Pagamento:</strong> {pedido.condicao_pagamento || 'A combinar'}
                </p>
                <p className="text-xs text-slate-700 mt-0.5">
                  <strong>Entrega:</strong> {pedido.metodo_entrega || 'Balcão'}
                </p>
                {pedido.endereco_entrega && (
                  <p className="text-xs text-slate-600 mt-0.5">{pedido.endereco_entrega}</p>
                )}
              </div>
            </div>

            {/* Itens */}
            <div className="mb-6">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-xs uppercase">
                    <th className="py-2.5 px-3 border border-slate-200">Descrição do Item / Serviço</th>
                    <th className="py-2.5 px-3 border border-slate-200 text-center w-20">Qtd</th>
                    <th className="py-2.5 px-3 border border-slate-200 text-right w-28">Unitário</th>
                    <th className="py-2.5 px-3 border border-slate-200 text-right w-32">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.length > 0 ? (
                    itens.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="py-2.5 px-3 border border-slate-200 font-medium text-slate-800">
                          {it.descricao}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-200 text-center">
                          {Number(it.quantidade)}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-200 text-right">
                          {formatMoeda(it.preco_unitario)}
                        </td>
                        <td className="py-2.5 px-3 border border-slate-200 text-right font-semibold">
                          {formatMoeda(Number(it.quantidade) * Number(it.preco_unitario))}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="py-2.5 px-3 border border-slate-200">
                        {pedido.servico || 'Serviços / Produtos'}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-center">1</td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right">
                        {formatMoeda(subtotal)}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-200 text-right font-semibold">
                        {formatMoeda(subtotal)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Totais */}
            <div className="flex justify-end mb-6">
              <div className="w-full sm:w-72 space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-semibold">{formatMoeda(subtotal)}</span>
                </div>
                {desconto > 0 && (
                  <div className="flex justify-between text-red-600">
                    <span>Desconto:</span>
                    <span className="font-semibold">- {formatMoeda(desconto)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-black text-[#0F4C81] border-t-2 border-slate-200 pt-2">
                  <span>TOTAL:</span>
                  <span>{formatMoeda(valorTotal)}</span>
                </div>
              </div>
            </div>

            {/* Observações */}
            {pedido.observacoes && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 mb-6">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Observações
                </h3>
                <p className="text-xs text-slate-700 whitespace-pre-wrap">{pedido.observacoes}</p>
              </div>
            )}

            {/* Rodapé */}
            <div className="border-t border-slate-200 pt-4 text-center text-[11px] text-slate-500 space-y-1">
              {isOrcamento && (
                <p className="font-semibold text-slate-600">
                  Orçamento sujeito a confirmação de prazo e disponibilidade. Validade sugerida: 7 dias.
                </p>
              )}
              <p>Documento emitido pelo EasyFlow ERP</p>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(<div className="orc-print-portal">{conteudo}</div>, document.body);
}
