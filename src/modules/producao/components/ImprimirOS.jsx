import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/supabaseClient';
import { usePermissoes } from '@/contexts/PermissaoContext';

const formatDataLocal = (valor) => {
  if (!valor) return 'A Combinar';
  const limpo = String(valor).slice(0, 10);
  const [ano, mes, dia] = limpo.split('-');
  if (ano && mes && dia) return `${dia}/${mes}/${ano}`;
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? 'A Combinar' : d.toLocaleDateString('pt-BR');
};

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

export default function ImprimirOS({ os, onClose }) {
  const { empresa: empresaCtx } = usePermissoes();
  const [empresa, setEmpresa] = useState(null);
  const [prontoParaImprimir, setProntoParaImprimir] = useState(false);
  const disparouRef = useRef(false);

  useEffect(() => {
    if (!os) return;
    let ativo = true;
    disparouRef.current = false;
    setProntoParaImprimir(false);

    const carregarEmpresa = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        let query = supabase
          .from('configuracoes_empresa')
          .select('nome_empresa, documento, telefone, email_contato, logo_url')
          .limit(1);
        if (empresaCtx?.id) query = query.eq('empresa_id', empresaCtx.id);
        else if (user?.id) query = query.eq('user_id', user.id);

        const { data, error } = await query.maybeSingle();

        if (!ativo) return;
        if (error) {
          console.warn('Aviso ao carregar configuracoes_empresa:', error.message);
        }
        setEmpresa(data || {});
      } catch (err) {
        console.warn('Erro de conexão ao carregar configuracoes_empresa:', err);
        if (ativo) setEmpresa({});
      } finally {
        if (ativo) setProntoParaImprimir(true);
      }
    };

    carregarEmpresa();
    return () => {
      ativo = false;
    };
  }, [os, empresaCtx?.id]);

  useEffect(() => {
    if (!os || !prontoParaImprimir || disparouRef.current) return;
    disparouRef.current = true;

    const timerPrint = setTimeout(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    }, 450);

    return () => {
      clearTimeout(timerPrint);
    };
  }, [os, prontoParaImprimir]);

  if (!os || !prontoParaImprimir || typeof document === 'undefined') return null;

  const empresaInfo = empresa || {};
  const materiais = parseMateriais(os.materiais_utilizados);

  const conteudo = (
    <div className="os-print-overlay fixed inset-0 bg-white z-[99999] flex flex-col p-8 text-black font-sans overflow-auto">
      <style>{`
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body > *:not(.os-print-portal) {
            display: none !important;
          }
          .os-print-portal,
          .os-print-overlay {
            position: static !important;
            inset: auto !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            z-index: auto !important;
          }
          .os-print-acoes {
            display: none !important;
          }
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
        }
      `}</style>

      {/* Barra discreta apenas na tela (oculta no papel) */}
      <div className="os-print-acoes flex justify-end gap-2 mb-4 pb-3 border-b border-slate-200">
        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-1.5 rounded-lg bg-[#0F4C81] text-white text-xs font-bold hover:bg-[#0a3863]"
        >
          Imprimir novamente
        </button>
        <button
          type="button"
          onClick={() => onClose?.()}
          className="px-4 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200"
        >
          Fechar
        </button>
      </div>

      {/* CABEÇALHO */}
      <div className="flex justify-between items-start border-b-2 border-black pb-6 mb-6">
        <div className="flex gap-6 items-center">
          {empresaInfo.logo_url && (
            <img
              src={empresaInfo.logo_url}
              alt="Logo"
              className="w-32 max-h-20 object-contain"
            />
          )}
          <div>
            <h1 className="text-2xl font-black uppercase">
              {empresaInfo.nome_empresa || 'EasyFlow'}
            </h1>
            <p className="text-sm">CNPJ: {empresaInfo.documento || '---'}</p>
            <p className="text-sm">
              Tel: {empresaInfo.telefone || '---'} | Email: {empresaInfo.email_contato || '---'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <h2 className="text-3xl font-black border-2 border-black px-4 py-2 rounded-lg">
            O.S #{String(os.id).substring(0, 8).toUpperCase()}
          </h2>
          <p className="text-sm font-bold mt-2 uppercase">
            {os.tipo_op === 'Interna' ? 'Uso Interno' : 'Produção Externa'}
          </p>
        </div>
      </div>

      {/* DADOS DO CLIENTE E PRAZOS */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="border border-black p-4 rounded-lg">
          <h3 className="text-xs font-bold uppercase mb-2 border-b border-gray-300 pb-1">
            Dados do Solicitante
          </h3>
          <p className="text-lg font-bold uppercase">
            {os.solicitante_nome || 'Cliente Balcão'}
          </p>
          <p className="text-sm mt-1">
            <span className="font-bold">Abertura:</span> {formatDataLocal(os.data_abertura)}
          </p>
          <p className="text-sm">
            <span className="font-bold">Previsão Entrega:</span>{' '}
            {formatDataLocal(os.data_conclusao)}
          </p>
        </div>
        <div className="border border-black p-4 rounded-lg">
          <h3 className="text-xs font-bold uppercase mb-2 border-b border-gray-300 pb-1">
            Informações de Produção
          </h3>
          <p className="text-sm">
            <span className="font-bold">Responsável:</span> {os.responsavel || 'Não Atribuído'}
          </p>
          <p className="text-sm mt-1">
            <span className="font-bold">Status Atual:</span> {os.status || 'Pendente'}
          </p>
        </div>
      </div>

      {/* DESCRITIVO */}
      <div className="border border-black p-4 rounded-lg mb-6 flex-1">
        <h3 className="text-xs font-bold uppercase mb-2 border-b border-gray-300 pb-1">
          Descritivo do Serviço / Observações
        </h3>
        <p className="text-base whitespace-pre-wrap">
          {os.descricao_solicitacao || os.descricao || '---'}
        </p>

        {os.observacoes && (
          <div className="mt-4 p-3 bg-gray-100 border-l-4 border-black">
            <h4 className="text-xs font-bold uppercase">Avisos Internos:</h4>
            <p className="text-sm">{os.observacoes}</p>
          </div>
        )}
      </div>

      {/* MATERIAIS */}
      {materiais.length > 0 && (
        <div className="mb-6">
          <h3 className="text-xs font-bold uppercase mb-2">Materiais Listados para Saída:</h3>
          <table className="w-full text-left border-collapse border border-black text-sm">
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black p-2">Item / Descrição</th>
                <th className="border border-black p-2 text-center w-24">Qtd</th>
              </tr>
            </thead>
            <tbody>
              {materiais.map((item, idx) => (
                <tr key={item.id || idx}>
                  <td className="border border-black p-2">{item.descricao}</td>
                  <td className="border border-black p-2 text-center font-bold">{item.qtd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ASSINATURAS */}
      <div className="mt-auto grid grid-cols-2 gap-8 pt-12">
        <div className="text-center">
          <div className="border-t border-black w-full pt-2">
            <p className="text-sm font-bold">Assinatura da Produção</p>
            <p className="text-xs">Data: ____/____/________</p>
          </div>
        </div>
        <div className="text-center">
          <div className="border-t border-black w-full pt-2">
            <p className="text-sm font-bold">Assinatura do Cliente / Retirada</p>
            <p className="text-xs">Data: ____/____/________</p>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(
    <div className="os-print-portal">{conteudo}</div>,
    document.body
  );
}