import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from "@/supabaseClient";
import { toast } from "@/services/feedback";

// Importações dos modais existentes
import ModalNovaOS from "@/modules/producao/components/ModalNovaOS";
import ModalPedidoVenda from "@/modules/vendas/components/ModalPedidoVenda";

// Ícones
const CloseIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>;
const CheckCircleIcon = () => <svg className="w-5 h-5 text-green-500 bg-white rounded-full" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>;
const ClockIcon = () => <svg className="w-5 h-5 text-blue-500 bg-white rounded-full" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>;

const EditIcon = () => <svg className="w-4 h-4 text-slate-400 hover:text-[#0F4C81] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>;
const SaveIcon = () => <svg className="w-4 h-4 text-green-600 hover:text-green-700 animate-pulse transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>;

const formatMoeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

export default function ModalPerfilCliente({ isOpen, cliente, onClose }) {
  const [abaAtiva, setAbaAtiva] = useState('Histórico');
  const [anotacoes, setAnotacoes] = useState('');

  const [isEditandoNota, setIsEditandoNota] = useState(false);
  const [statusSalvo, setStatusSalvo] = useState(false);

  // Estados para controlar o Pop-up de Escolha e os Modais específicos
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isOSOpen, setIsOSOpen] = useState(false);
  const [isVendaOpen, setIsVendaOpen] = useState(false);

  const [historico, setHistorico] = useState([]);
  const [transacoesCliente, setTransacoesCliente] = useState([]);
  const [isLoadingFin, setIsLoadingFin] = useState(false);
  const [isAddingInteracao, setIsAddingInteracao] = useState(false);
  const [isSavingInteracao, setIsSavingInteracao] = useState(false);
  const [novaInteracao, setNovaInteracao] = useState({ tipo: 'Diagnóstico', titulo: '', descricao: '' });

  const nomeCliente = cliente?.nome_razao || cliente?.nome || 'Sem Nome';
  const telefoneCliente = cliente?.telefone || cliente?.tel || '';

  const fetchHistorico = useCallback(async (clienteId) => {
    if (!clienteId) return;
    const { data, error } = await supabase
      .from('interacoes_cliente')
      .select('*')
      .eq('cliente_id', clienteId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar histórico do cliente:', error);
      setHistorico([]);
    } else if (data) {
      const unicos = Array.from(new Map(data.map((item) => [item.id, item])).values());
      setHistorico(unicos);
    }
  }, []);

  const fetchFinanceiroCliente = useCallback(async (clienteObj) => {
    if (!clienteObj?.id) return;
    setIsLoadingFin(true);
    try {
      const { data: vendasCli } = await supabase
        .from('vendas')
        .select('id')
        .eq('cliente_id', clienteObj.id);

      const vendaIds = (vendasCli || []).map((v) => v.id);
      const nomeBusca = clienteObj.nome_razao || clienteObj.nome || '';

      let resultados = [];
      if (vendaIds.length > 0) {
        const { data: transVendas } = await supabase
          .from('transacoes')
          .select('*')
          .in('venda_id', vendaIds)
          .order('data_vencimento', { ascending: false });
        resultados = [...resultados, ...(transVendas || [])];
      }

      if (nomeBusca) {
        const { data: transNome } = await supabase
          .from('transacoes')
          .select('*')
          .eq('cliente', nomeBusca)
          .order('data_vencimento', { ascending: false })
          .limit(50);
        resultados = [...resultados, ...(transNome || [])];
      }

      const unicos = Array.from(new Map(resultados.map((t) => [t.id, t])).values())
        .sort((a, b) => String(b.data_vencimento || '').localeCompare(String(a.data_vencimento || '')));
      setTransacoesCliente(unicos);
    } catch (err) {
      console.error('Erro ao buscar financeiro do cliente:', err);
      setTransacoesCliente([]);
    } finally {
      setIsLoadingFin(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && cliente) {
      setAbaAtiva('Histórico');
      setAnotacoes(cliente.anotacoes || '');
      setIsEditandoNota(false);
      setIsMenuOpen(false);
      setHistorico([]);
      setTransacoesCliente([]);
      setIsAddingInteracao(false);
      fetchHistorico(cliente.id);
      fetchFinanceiroCliente(cliente);
    }
  }, [isOpen, cliente, fetchHistorico, fetchFinanceiroCliente]);

  const handleAcaoNota = async () => {
    if (!isEditandoNota) {
      setIsEditandoNota(true);
    } else {
      const { error } = await supabase.from('clientes').update({ anotacoes }).eq('id', cliente.id);
      if (!error) {
        setIsEditandoNota(false);
        setStatusSalvo(true);
        setTimeout(() => setStatusSalvo(false), 2000);
      } else {
        toast.error("Erro ao salvar anotação.");
      }
    }
  };

  const handleSalvarInteracao = async () => {
    if (isSavingInteracao) return;
    if (!novaInteracao.titulo.trim()) { toast.warning("Dê um título para a interação."); return; }

    setIsSavingInteracao(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Sessão expirada. Faça login novamente.");
        return;
      }

      const interacao = {
        cliente_id: cliente.id,
        user_id: user.id,
        tipo: novaInteracao.tipo,
        titulo: novaInteracao.titulo.trim(),
        descricao: novaInteracao.descricao.trim(),
      };

      const { error } = await supabase.from('interacoes_cliente').insert([interacao]);
      if (!error) {
        setNovaInteracao({ tipo: 'Diagnóstico', titulo: '', descricao: '' });
        setIsAddingInteracao(false);
        fetchHistorico(cliente.id);
      } else {
        toast.error(`Erro ao salvar interação: ${error.message}`);
      }
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setIsSavingInteracao(false);
    }
  };

  if (!isOpen || !cliente) return null;

  const iniciais = nomeCliente.trim().substring(0, 2).toUpperCase() || 'CL';

  return (
    <>
      <div className="fixed inset-0 z-[9990] flex justify-end bg-black/40 backdrop-blur-sm transition-opacity">
        <div className="bg-white w-full max-w-5xl h-full shadow-2xl animate-fade-in flex flex-col sm:flex-row overflow-hidden relative">

          {/* COLUNA ESQUERDA - RESUMO */}
          <div className="w-full sm:w-1/3 bg-slate-50 border-r border-slate-200 flex flex-col h-full overflow-y-auto custom-scrollbar">
            <div className="p-8 flex flex-col items-center text-center border-b border-slate-200 relative">
              <div className="w-24 h-24 rounded-full bg-[#0F4C81] text-white flex items-center justify-center text-3xl font-bold shadow-md mb-4 ring-4 ring-white">
                {iniciais}
              </div>
              <h3 className="font-bold text-xl text-slate-800">{nomeCliente}</h3>
              <div className="flex items-center gap-2 mt-2 mb-4">
                <span className={`w-2 h-2 rounded-full ${cliente.status_temperatura === 'Quente' ? 'bg-green-500' : cliente.status_temperatura === 'Morno' ? 'bg-yellow-500' : 'bg-blue-400'}`}></span>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{cliente.status_temperatura}</span>
              </div>

              {/* BOTÃO NOVA SOLICITAÇÃO COM POP-UP DE ESCOLHA */}
              <div className="w-full relative">
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="w-full bg-[#1B9C85] text-white py-3 rounded-lg text-sm font-semibold hover:bg-[#15806c] transition-colors shadow-sm flex items-center justify-center gap-2"
                >
                  Nova Solicitação
                  <svg className={`w-4 h-4 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                </button>

                {/* POP-UP FLUTUANTE DE ESCOLHA */}
                {isMenuOpen && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden animate-fade-in p-1 space-y-1">
                    <button
                      type="button"
                      onClick={() => { setIsMenuOpen(false); setIsOSOpen(true); }}
                      className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg flex items-center justify-between group transition-colors"
                    >
                      <span>Ordem de Serviço (O.S)</span>
                      <span className="text-xs bg-blue-50 text-[#0F4C81] px-2 py-0.5 rounded font-bold">Produção</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsMenuOpen(false); setIsVendaOpen(true); }}
                      className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg flex items-center justify-between group transition-colors"
                    >
                      <span>Novo Pedido de Venda</span>
                      <span className="text-xs bg-green-50 text-[#1B9C85] px-2 py-0.5 rounded font-bold">Comercial</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-6 flex-1 space-y-6">
              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Detalhes</h4>
                <div className="space-y-3 text-sm text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Estágio:</span>
                    <span className="font-medium text-[#0F4C81]">{cliente.estagio_funil}</span>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Etiquetas (Tags)</h4>
                <div className="flex flex-wrap gap-2">
                  {cliente.tags && cliente.tags.map((tag) => (
                    <span key={tag} className="px-2 py-1 bg-blue-100 text-blue-700 rounded-md text-[11px] font-bold">{tag}</span>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Anotações Fixas</h4>
                  <div className="flex items-center gap-2">
                    {statusSalvo && <span className="text-[10px] text-green-600 font-bold animate-fade-in">Salvo!</span>}
                    <button
                      type="button"
                      onClick={handleAcaoNota}
                      className="p-1 hover:bg-slate-200 rounded transition-colors"
                      title={isEditandoNota ? "Clique para Salvar" : "Clique para Editar"}
                    >
                      {isEditandoNota ? <SaveIcon /> : <EditIcon />}
                    </button>
                  </div>
                </div>
                <textarea
                  value={anotacoes}
                  onChange={(e) => setAnotacoes(e.target.value)}
                  readOnly={!isEditandoNota}
                  className={`w-full h-32 p-3 rounded-lg text-sm transition-colors resize-none focus:outline-none ${
                    isEditandoNota
                      ? 'bg-white border border-yellow-400 ring-1 ring-yellow-400 text-slate-800 shadow-sm'
                      : 'bg-yellow-50/60 border border-yellow-200/80 text-slate-600 cursor-default'
                  }`}
                  placeholder="Clique no ícone de lápis acima para adicionar anotações..."
                />
              </div>
            </div>
          </div>

          {/* COLUNA DIREITA - ABAS */}
          <div className="w-full sm:w-2/3 flex flex-col bg-white h-full">
            <div className="px-6 py-4 flex justify-between items-center bg-white border-b border-slate-100 shadow-sm">
              <h3 className="font-bold text-xl text-[#0F4C81]">Dossiê do Cliente</h3>
              <button type="button" onClick={onClose} className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-2 rounded-full transition-colors">
                <CloseIcon />
              </button>
            </div>

            <div className="flex border-b border-slate-100 px-4 bg-slate-50 shrink-0">
              {['Histórico', 'Dados', 'Financeiro'].map((aba) => (
                <button
                  type="button"
                  key={aba}
                  onClick={() => setAbaAtiva(aba)}
                  className={`px-6 py-4 text-sm font-semibold border-b-2 transition-colors ${abaAtiva === aba ? 'border-[#0F4C81] text-[#0F4C81]' : 'border-transparent text-slate-500'}`}
                >
                  {aba}
                </button>
              ))}
            </div>

            <div className="p-8 flex-1 overflow-y-auto custom-scrollbar bg-white">

              {abaAtiva === 'Histórico' && (
                <div className="space-y-6 animate-fade-in">
                  <div className="flex justify-between items-center mb-6">
                    <h4 className="font-bold text-slate-800">Linha do Tempo</h4>
                    {!isAddingInteracao && (
                      <button type="button" onClick={() => setIsAddingInteracao(true)} className="text-xs font-semibold text-[#1B9C85] border border-[#1B9C85] px-3 py-1.5 rounded hover:bg-[#1B9C85] hover:text-white transition-colors">
                        + Registrar Interação
                      </button>
                    )}
                  </div>

                  {isAddingInteracao && (
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6 animate-fade-in">
                      <div className="grid grid-cols-2 gap-4 mb-3">
                        <select value={novaInteracao.tipo} onChange={(e) => setNovaInteracao({ ...novaInteracao, tipo: e.target.value })} className="p-2 border rounded-lg text-sm">
                          <option>Qualificação</option>
                          <option>Diagnóstico</option>
                          <option>Proposta</option>
                          <option>Apresentação</option>
                          <option>Fechamento</option>
                          <option>Geral</option>
                        </select>
                        <input type="text" placeholder="Título (Ex: Reunião de Briefing)" value={novaInteracao.titulo} onChange={(e) => setNovaInteracao({ ...novaInteracao, titulo: e.target.value })} className="p-2 border rounded-lg text-sm" />
                      </div>
                      <textarea placeholder="Resumo do que foi conversado..." value={novaInteracao.descricao} onChange={(e) => setNovaInteracao({ ...novaInteracao, descricao: e.target.value })} className="w-full p-2 border rounded-lg text-sm mb-3 h-20 resize-none" />
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setIsAddingInteracao(false)} disabled={isSavingInteracao} className="px-4 py-2 text-sm text-slate-500 hover:bg-slate-200 rounded-lg">Cancelar</button>
                        <button type="button" onClick={handleSalvarInteracao} disabled={isSavingInteracao} className="px-4 py-2 text-sm bg-[#0F4C81] text-white rounded-lg disabled:opacity-60">{isSavingInteracao ? 'Salvando...' : 'Salvar'}</button>
                      </div>
                    </div>
                  )}

                  <div className="relative border-l-2 border-slate-100 ml-3 space-y-8">
                    {historico.length === 0 && !isAddingInteracao && <p className="text-sm text-slate-400 pl-4">Nenhuma interação registrada ainda.</p>}
                    {historico.map((item) => (
                      <div key={item.id} className="relative pl-8">
                        <div className="absolute -left-3 top-0">
                          {item.tipo === 'Fechamento' ? <CheckCircleIcon /> : <ClockIcon />}
                        </div>
                        <div className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm">
                          <div className="flex justify-between items-start mb-2">
                            <h5 className="font-bold text-sm text-slate-800">{item.titulo}</h5>
                            <span className="text-xs font-medium text-slate-400">
                              {new Date(item.created_at).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          <span className="inline-block px-2 py-0.5 bg-blue-50 text-blue-600 rounded text-[10px] font-bold uppercase mb-2">{item.tipo}</span>
                          <p className="text-sm text-slate-600 whitespace-pre-wrap">{item.descricao}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {abaAtiva === 'Dados' && (
                <div className="space-y-8 animate-fade-in">
                  <div>
                    <h4 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2 mb-4">Informações de Contato</h4>
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <span className="block text-xs font-bold text-slate-400 uppercase mb-1">E-mail Principal</span>
                        <span className="text-sm text-slate-700">{cliente.email || 'Não informado'}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-400 uppercase mb-1">WhatsApp / Telefone</span>
                        <span className="text-sm text-slate-700">{telefoneCliente || 'Não informado'}</span>
                      </div>
                      <div>
                        <span className="block text-xs font-bold text-slate-400 uppercase mb-1">CPF / CNPJ</span>
                        <span className="text-sm text-slate-700">{cliente.documento || 'Não informado'}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-2 mb-4">Endereço (Faturamento / Entrega)</h4>
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-100 text-sm text-slate-700 space-y-1">
                      <p><span className="font-medium text-slate-500">Rua:</span> {cliente.logradouro || '-'}, {cliente.numero || '-'}</p>
                      <p><span className="font-medium text-slate-500">Bairro:</span> {cliente.bairro || '-'}</p>
                      <p><span className="font-medium text-slate-500">Cidade/UF:</span> {cliente.cidade_uf || '-'}</p>
                      <p><span className="font-medium text-slate-500">CEP:</span> {cliente.cep || '-'}</p>
                    </div>
                  </div>
                </div>
              )}

              {abaAtiva === 'Financeiro' && (
                <div className="space-y-4 animate-fade-in">
                  <h4 className="font-bold text-slate-800">Lançamentos Financeiros do Cliente</h4>
                  {isLoadingFin ? (
                    <p className="text-sm text-slate-400 py-6 text-center">Carregando lançamentos...</p>
                  ) : transacoesCliente.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">Nenhum lançamento financeiro vinculado a este cliente.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                      {transacoesCliente.map((t) => (
                        <div key={t.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50">
                          <div>
                            <div className="text-sm font-semibold text-slate-800">{t.descricao || t.categoria || 'Lançamento'}</div>
                            <div className="text-xs text-slate-400">
                              Venc.: {t.data_vencimento ? new Date(`${String(t.data_vencimento).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '---'}
                              {t.forma_pagamento ? ` • ${t.forma_pagamento}` : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-bold text-slate-800">{formatMoeda(t.valor)}</div>
                            <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              String(t.status || '').toLowerCase() === 'pago'
                                ? 'bg-emerald-100 text-emerald-700'
                                : ['cancelado', 'cancelada', 'estornado'].includes(String(t.status || '').toLowerCase())
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}>
                              {t.status || 'Pendente'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* MODAL DE ORDEM DE SERVIÇO */}
      <ModalNovaOS
        isOpen={isOSOpen}
        onClose={() => setIsOSOpen(false)}
        dadosIniciais={{
          solicitante_nome: nomeCliente,
        }}
      />

      {/* MODAL DE PEDIDO DE VENDA */}
      <ModalPedidoVenda
        isOpen={isVendaOpen}
        onClose={() => setIsVendaOpen(false)}
        onSuccess={() => fetchFinanceiroCliente(cliente)}
        clienteInicial={cliente}
      />
    </>
  );
}