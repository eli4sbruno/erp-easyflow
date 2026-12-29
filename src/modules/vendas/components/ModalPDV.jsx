import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/supabaseClient';
import ModalPagamento from '@/modules/financeiro/components/ModalPagamento';
import ImprimirReciboPDV from './ImprimirReciboPDV';
import { toast, confirmarAcao } from '@/services/feedback';

const CloseIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>;
const TrashIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>;
const SearchIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>;
const ChevronDownIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>;

const formatMoeda = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);

const parseMoedaInput = (raw) => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  const texto = String(raw ?? '').trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!texto) return 0;
  if (texto.includes(',')) {
    const num = Number(texto.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(num) ? num : 0;
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(texto)) {
    const num = Number(texto.replace(/\./g, ''));
    return Number.isFinite(num) ? num : 0;
  }
  const num = Number(texto);
  return Number.isFinite(num) ? num : 0;
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const isCategoriaServico = (cat) => {
  const norm = String(cat || '').trim().toLowerCase();
  return norm === 'serviço' || norm === 'servico';
};

const dataLocalISO = () => new Date().toLocaleDateString('en-CA');

export default function ModalPDV({ isOpen, onClose, onSuccess }) {
  const buscaInputRef = useRef(null);
  const pressTimeoutRef = useRef(null);
  const pressIntervalRef = useRef(null);
  const salvandoRef = useRef(false);
  const buscaSeqRef = useRef(0);

  const [busca, setBusca] = useState('');
  const [sugestoes, setSugestoes] = useState([]);
  const [showSugestoes, setShowSugestoes] = useState(false);

  const [carrinho, setCarrinho] = useState([]);
  const [cliente, setCliente] = useState('Cliente Balcão');
  const [clienteId, setClienteId] = useState(null);
  const [clientesCadastrados, setClientesCadastrados] = useState([]);
  const [showClientesDropdown, setShowClientesDropdown] = useState(false);

  const [descontoStr, setDescontoStr] = useState('');
  const [observacao, setObservacao] = useState('');

  const [showPagamento, setShowPagamento] = useState(false);
  const [reciboData, setReciboData] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const subtotal = round2(
    carrinho.reduce((acc, item) => acc + (Number(item.quantidade || 0) * Number(item.preco_venda || 0)), 0)
  );
  const desconto = round2(Math.min(subtotal, Math.max(0, parseMoedaInput(descontoStr))));
  const total = round2(Math.max(0, subtotal - desconto));

  const stopChanging = useCallback(() => {
    if (pressTimeoutRef.current) clearTimeout(pressTimeoutRef.current);
    if (pressIntervalRef.current) clearInterval(pressIntervalRef.current);
    pressTimeoutRef.current = null;
    pressIntervalRef.current = null;
  }, []);

  const resetPDV = useCallback(() => {
    stopChanging();
    salvandoRef.current = false;
    setIsSaving(false);
    setBusca('');
    setSugestoes([]);
    setShowSugestoes(false);
    setCarrinho([]);
    setCliente('Cliente Balcão');
    setClienteId(null);
    setShowClientesDropdown(false);
    setDescontoStr('');
    setObservacao('');
    setShowPagamento(false);
    setReciboData(null);
  }, [stopChanging]);

  const carregarClientes = useCallback(async (termoBusca = '') => {
    let query = supabase
      .from('clientes')
      .select('id, nome_razao')
      .eq('ativo', true)
      .order('nome_razao', { ascending: true })
      .limit(100);

    const limpo = termoBusca.trim();
    if (limpo && limpo.toLowerCase() !== 'cliente balcão') {
      query = query.ilike('nome_razao', `%${limpo}%`);
    }

    const { data, error } = await query;
    if (!error && data) {
      setClientesCadastrados(data);
    }
  }, []);

  const abrirPagamentoValidado = useCallback(() => {
    if (carrinho.length === 0 || isSaving) return;

    for (const item of carrinho) {
      if (isCategoriaServico(item.categoria) || item.permitir_saldo_negativo) continue;
      const saldoDisp = Number(item.quantidade_atual ?? 0);
      if (Number(item.quantidade || 0) > saldoDisp) {
        toast.warning(`Estoque insuficiente para "${item.nome}". Disponível: ${saldoDisp} ${item.unidade_medida || 'un'}.`);
        return;
      }
    }

    setShowPagamento(true);
  }, [carrinho, isSaving]);

  useEffect(() => {
    return () => stopChanging();
  }, [stopChanging]);

  useEffect(() => {
    if (isOpen) {
      salvandoRef.current = false;
      setIsSaving(false);
      carregarClientes();
      setTimeout(() => buscaInputRef.current?.focus(), 100);
    }
  }, [isOpen, carregarClientes]);

  useEffect(() => {
    if (!isOpen || showPagamento || reciboData) return;

    const handleKeyDown = (e) => {
      switch (e.key) {
        case 'F2':
          e.preventDefault();
          buscaInputRef.current?.focus();
          break;
        case 'F4':
          e.preventDefault();
          document.getElementById('input-desconto')?.focus();
          break;
        case 'F12':
          e.preventDefault();
          abrirPagamentoValidado();
          break;
        case 'Escape':
          if (showClientesDropdown) {
            setShowClientesDropdown(false);
            return;
          }
          if (carrinho.length > 0) {
            confirmarAcao({
              title: 'Limpar carrinho do PDV',
              message: 'Deseja cancelar a venda atual e limpar o carrinho?',
              confirmText: 'Sim, limpar',
              variant: 'warning',
            }).then((confirmado) => {
              if (!confirmado) return;
              setCarrinho([]);
              setDescontoStr('');
              setBusca('');
              setSugestoes([]);
              setShowSugestoes(false);
              buscaInputRef.current?.focus();
            });
          } else {
            resetPDV();
            onClose();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showPagamento, carrinho, reciboData, isSaving, showClientesDropdown, onClose, resetPDV, abrirPagamentoValidado]);

  const clientesFiltrados = clientesCadastrados.filter((c) => {
    const termo = (cliente || '').trim().toLowerCase();
    if (!termo || termo === 'cliente balcão') return true;
    return (c.nome_razao || '').toLowerCase().includes(termo);
  });

  const handleClienteInputChange = (e) => {
    const valor = e.target.value;
    setCliente(valor);
    setClienteId(null);
    setShowClientesDropdown(true);
    carregarClientes(valor);
  };

  const selecionarClienteCadastrado = (cli) => {
    setCliente(cli.nome_razao);
    setClienteId(cli.id);
    setShowClientesDropdown(false);
  };

  const selecionarClienteBalcao = () => {
    setCliente('Cliente Balcão');
    setClienteId(null);
    setShowClientesDropdown(false);
  };

  const buscarProdutosSeguros = async (termoLimpo, limite = 10) => {
    const [resCodigo, resNome] = await Promise.all([
      supabase
        .from('produtos')
        .select('*')
        .eq('ativo', true)
        .eq('codigo_barras', termoLimpo)
        .limit(limite),
      supabase
        .from('produtos')
        .select('*')
        .eq('ativo', true)
        .ilike('nome', `%${termoLimpo}%`)
        .limit(limite),
    ]);

    if (resCodigo.error) console.error('Erro ao buscar por código de barras:', resCodigo.error);
    if (resNome.error) console.error('Erro ao buscar por nome:', resNome.error);

    const mapa = new Map();
    for (const p of [...(resCodigo.data || []), ...(resNome.data || [])]) {
      if (!mapa.has(p.id)) mapa.set(p.id, p);
    }
    return Array.from(mapa.values()).slice(0, limite);
  };

  const handleBuscaChange = async (e) => {
    const termo = e.target.value;
    setBusca(termo);
    const seq = ++buscaSeqRef.current;

    if (termo.trim().length >= 2) {
      const encontrados = await buscarProdutosSeguros(termo.trim(), 10);
      if (seq !== buscaSeqRef.current) return;
      setSugestoes(encontrados);
      setShowSugestoes(true);
    } else {
      setSugestoes([]);
      setShowSugestoes(false);
    }
  };

  const handleBuscaKeyDown = async (e) => {
    if (e.key === 'Enter' && busca.trim() !== '') {
      e.preventDefault();
      const encontrados = await buscarProdutosSeguros(busca.trim(), 1);
      if (encontrados.length > 0) {
        selecionarSugestao(encontrados[0]);
      } else {
        toast.warning('Produto não encontrado ou inativo!');
      }
    }
  };

  const selecionarSugestao = (produto) => {
    buscaSeqRef.current += 1;
    adicionarAoCarrinho(produto);
    setBusca('');
    setSugestoes([]);
    setShowSugestoes(false);
    setTimeout(() => buscaInputRef.current?.focus(), 50);
  };

  const adicionarAoCarrinho = (produto) => {
    const precoSeguro = Number(produto.preco_venda || 0);
    setCarrinho((prev) => {
      const existe = prev.find((item) => item.id === produto.id);
      if (existe) {
        return prev.map((item) => (item.id === produto.id ? { ...item, quantidade: item.quantidade + 1 } : item));
      }
      return [...prev, { ...produto, preco_venda: Number.isFinite(precoSeguro) ? precoSeguro : 0, quantidade: 1 }];
    });
  };

  const alterarQuantidade = (id, delta) => {
    setCarrinho((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const novaQtd = item.quantidade + delta;
          return novaQtd > 0 ? { ...item, quantidade: novaQtd } : item;
        }
        return item;
      })
    );
  };

  const removerItem = (id) => {
    setCarrinho((prev) => prev.filter((item) => item.id !== id));
  };

  const startChanging = (id, delta) => {
    stopChanging();
    alterarQuantidade(id, delta);

    pressTimeoutRef.current = setTimeout(() => {
      pressIntervalRef.current = setInterval(() => {
        alterarQuantidade(id, delta);
      }, 70);
    }, 400);
  };

  const confirmarVendaPDV = async (transacoesCriadas = []) => {
    if (salvandoRef.current || isSaving || carrinho.length === 0) return;
    salvandoRef.current = true;
    setIsSaving(true);

    const idsTransacoes = (transacoesCriadas || []).map((t) => t.id).filter(Boolean);

    const estornarTransacoesOrfas = async () => {
      if (idsTransacoes.length === 0) return;
      await supabase
        .from('transacoes')
        .update({ status: 'Cancelado' })
        .in('id', idsTransacoes);
    };

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        await estornarTransacoesOrfas();
        throw new Error('Sessão não encontrada. Faça login novamente.');
      }

      const dataHoje = dataLocalISO();
      const resumoServicos = carrinho.map((item) => `${item.quantidade}x ${item.nome}`).join(' | ');
      const nomeClienteFinal = (cliente || '').trim() || 'Cliente Balcão';

      const dadosVenda = {
        user_id: user.id,
        cliente_id: clienteId || null,
        valor_total: total,
        desconto: desconto,
        condicao_pagamento: 'À Vista',
        status: 'Entregue',
        vendedor: 'Caixa (PDV)',
        observacoes: observacao || `Cliente: ${nomeClienteFinal}`,
        data: dataHoje,
        servico: resumoServicos,
        metodo_entrega: 'Balcão',
      };

      const { data: vendaSalva, error: erroVenda } = await supabase
        .from('vendas')
        .insert([dadosVenda])
        .select()
        .single();

      if (erroVenda) {
        await estornarTransacoesOrfas();
        throw new Error(`Erro ao registrar venda no PDV: ${erroVenda.message}`);
      }

      if (idsTransacoes.length > 0) {
        const { error: erroVinc } = await supabase
          .from('transacoes')
          .update({ venda_id: vendaSalva.id })
          .in('id', idsTransacoes);

        if (erroVinc) {
          console.warn('Aviso ao vincular venda_id nas transações do PDV:', erroVinc.message);
        }
      }

      const payloadItens = carrinho.map((item) => ({
        venda_id: vendaSalva.id,
        produto_id: item.id || null,
        descricao: item.nome,
        quantidade: Number(item.quantidade),
        preco_unitario: Number(item.preco_venda || 0),
        user_id: user.id,
      }));

      const { data: itensInseridos, error: erroItens } = await supabase
        .from('itens_venda')
        .insert(payloadItens)
        .select('id, produto_id, quantidade');

      if (erroItens) {
        throw new Error(`Erro ao salvar itens da venda: ${erroItens.message}`);
      }

      const mapaCarrinho = new Map(carrinho.map((c) => [String(c.id), c]));

      if (itensInseridos?.length > 0) {
        for (const itemSalvo of itensInseridos) {
          if (!itemSalvo.produto_id || Number(itemSalvo.quantidade || 0) <= 0) continue;
          const prodOrig = mapaCarrinho.get(String(itemSalvo.produto_id));
          if (isCategoriaServico(prodOrig?.categoria)) continue;

          const { error: erroLedger } = await supabase.rpc('registrar_evento_estoque', {
            p_produto_id: itemSalvo.produto_id,
            p_delta: -Math.abs(Number(itemSalvo.quantidade)),
            p_origem_tipo: 'VENDA',
            p_origem_id: String(vendaSalva.id),
            p_deposito_id: null,
            p_idempotency_key: `pdv:${vendaSalva.id}:item:${itemSalvo.id}:baixa`,
            p_observacao: `Saída via PDV - Venda #${vendaSalva.id}`,
          });

          if (erroLedger && !String(erroLedger.message || '').toLowerCase().includes('duplicate')) {
            throw new Error(`Erro ao dar baixa no estoque pelo Ledger: ${erroLedger.message}`);
          }
        }
      }

      setReciboData({
        venda_id: vendaSalva.id,
        numero_pedido: vendaSalva.numero_pedido,
        cliente: nomeClienteFinal,
        itens: carrinho,
        subtotal: subtotal,
        desconto: desconto,
        total: total,
        operador: 'Caixa',
      });
      setShowPagamento(false);
    } finally {
      salvandoRef.current = false;
      setIsSaving(false);
    }
  };

  const handleFecharRecibo = useCallback(() => {
    resetPDV();
    onSuccess && onSuccess();
    onClose();
  }, [resetPDV, onSuccess, onClose]);

  if (!isOpen) return null;

  return (
    <>
      <div className={`fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] z-[9900] flex items-center justify-center p-4 ${reciboData ? 'hidden' : ''}`}>
        <div
          className="bg-[#F4F7F6] border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden animate-fade-in"
          onClick={() => {
            setShowSugestoes(false);
            setShowClientesDropdown(false);
          }}
        >
          <div className="bg-[#0F4C81] text-white px-6 py-4 flex justify-between items-center shrink-0">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight leading-none">Caixa Rápido (PDV)</h2>
                <p className="text-[11px] text-sky-100/80 mt-1">Venda direta de balcão com baixa automática no estoque</p>
              </div>
              <div className="hidden md:flex items-center gap-2 ml-2 text-[11px] font-medium">
                <span className="bg-white/10 border border-white/15 px-2.5 py-1 rounded-md text-sky-50">F2 Buscar</span>
                <span className="bg-white/10 border border-white/15 px-2.5 py-1 rounded-md text-sky-50">F4 Desconto</span>
                <span className="bg-[#1B9C85] border border-emerald-300/20 px-2.5 py-1 rounded-md text-white font-semibold">F12 Cobrar</span>
                <span className="bg-white/10 border border-white/15 px-2.5 py-1 rounded-md text-sky-50">ESC Limpar/Sair</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { resetPDV(); onClose(); }}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-sky-100 hover:text-white hover:bg-white/10 transition-colors"
              title="Fechar PDV"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="flex flex-col lg:flex-row flex-1 overflow-hidden">
            <div className="flex-1 flex flex-col p-5 gap-4 overflow-hidden">
              <div className="relative shrink-0">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <SearchIcon />
                </div>
                <input
                  ref={buscaInputRef}
                  type="text"
                  value={busca}
                  onChange={handleBuscaChange}
                  onKeyDown={handleBuscaKeyDown}
                  placeholder="Bipe o código de barras ou digite o nome do produto e aperte Enter..."
                  className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 shadow-xs focus:outline-none focus:border-[#1B9C85] focus:ring-2 focus:ring-[#1B9C85]/20 transition-all"
                />

                {showSugestoes && sugestoes.length > 0 && (
                  <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-[100] max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {sugestoes.map((prod) => (
                      <div
                        key={prod.id}
                        onClick={(e) => { e.stopPropagation(); selecionarSugestao(prod); }}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer flex justify-between items-center group transition-colors"
                      >
                        <div>
                          <div className="font-semibold text-sm text-slate-800 group-hover:text-[#0F4C81]">{prod.nome}</div>
                          <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${prod.quantidade_atual <= 0 ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-[#1B9C85]'}`}>
                              Estoque: {prod.quantidade_atual} {prod.unidade_medida || 'un'}
                            </span>
                            {prod.codigo_barras && <span>Cód: {prod.codigo_barras}</span>}
                          </div>
                        </div>
                        <div className="font-bold text-sm text-[#0F4C81]">
                          {formatMoeda(prod.preco_venda)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden flex flex-col">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-white">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Itens do Carrinho</span>
                  <span className="text-xs font-semibold text-slate-400">
                    {carrinho.reduce((acc, item) => acc + Number(item.quantidade || 0), 0)} un. no total
                  </span>
                </div>

                <div className="overflow-y-auto overflow-x-auto flex-1">
                  <table className="w-full min-w-[600px] text-left text-sm text-slate-600">
                    <thead className="bg-slate-50/80 text-slate-500 text-xs font-semibold uppercase border-b border-slate-200/80 sticky top-0 z-10">
                      <tr>
                        <th className="px-4 py-3 w-12 text-center">#</th>
                        <th className="px-4 py-3">Produto</th>
                        <th className="px-4 py-3 text-center w-28">Estoque</th>
                        <th className="px-4 py-3 text-center w-36">Qtd</th>
                        <th className="px-4 py-3 text-right w-28">Vlr. Unit</th>
                        <th className="px-4 py-3 text-right w-32">Subtotal</th>
                        <th className="px-4 py-3 text-center w-14"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {carrinho.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="py-20 text-center text-slate-400 text-sm">
                            Nenhum item adicionado. Busque por nome ou bipe o código de barras para iniciar.
                          </td>
                        </tr>
                      ) : (
                        carrinho.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-4 py-3 text-center text-xs font-semibold text-slate-400">{index + 1}</td>
                            <td className="px-4 py-3 font-semibold text-slate-800">{item.nome}</td>
                            <td className="px-4 py-3 text-center">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-medium">
                                {item.quantidade_atual} {item.unidade_medida || 'un'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center select-none">
                              <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5">
                                <button
                                  type="button"
                                  onPointerDown={(e) => { e.preventDefault(); startChanging(item.id, -1); }}
                                  onPointerUp={stopChanging}
                                  onPointerLeave={stopChanging}
                                  onPointerCancel={stopChanging}
                                  className="w-7 h-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-[#0F4C81] font-bold transition-colors touch-none"
                                >
                                  -
                                </button>
                                <span className="w-8 text-center font-bold text-sm text-slate-800">{item.quantidade}</span>
                                <button
                                  type="button"
                                  onPointerDown={(e) => { e.preventDefault(); startChanging(item.id, 1); }}
                                  onPointerUp={stopChanging}
                                  onPointerLeave={stopChanging}
                                  onPointerCancel={stopChanging}
                                  className="w-7 h-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-[#1B9C85] font-bold transition-colors touch-none"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-slate-600">{formatMoeda(item.preco_venda)}</td>
                            <td className="px-4 py-3 text-right font-bold text-[#0F4C81]">{formatMoeda(item.quantidade * item.preco_venda)}</td>
                            <td className="px-4 py-3 text-center">
                              <button
                                type="button"
                                onClick={() => removerItem(item.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                                title="Remover item"
                              >
                                <TrashIcon />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="w-full lg:w-96 bg-white border-t lg:border-t-0 lg:border-l border-slate-200/90 p-5 flex flex-col justify-between shrink-0">
              <div className="space-y-4">
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">Cliente</label>
                    <button
                      type="button"
                      onClick={selecionarClienteBalcao}
                      className="text-[11px] font-semibold text-[#0F4C81] hover:text-[#1B9C85] transition-colors cursor-pointer"
                    >
                      Usar Balcão
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={cliente}
                      onFocus={() => setShowClientesDropdown(true)}
                      onChange={handleClienteInputChange}
                      className="w-full pl-3.5 pr-9 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:bg-white focus:outline-none focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/15 transition-all"
                      placeholder="Buscar cliente cadastrado ou digitar nome..."
                    />
                    <button
                      type="button"
                      onClick={() => setShowClientesDropdown((prev) => !prev)}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Listar clientes cadastrados"
                    >
                      <ChevronDownIcon />
                    </button>
                  </div>

                  {clienteId && (
                    <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-[#1B9C85] text-[11px] font-semibold">
                      Cliente cadastrado selecionado
                    </span>
                  )}

                  {showClientesDropdown && (
                    <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-[120] max-h-52 overflow-y-auto divide-y divide-slate-100">
                      <button
                        type="button"
                        onClick={selecionarClienteBalcao}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-xs transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-slate-700">Cliente Balcão</span>
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-500">Padrão</span>
                      </button>

                      {clientesFiltrados.length === 0 ? (
                        <div className="px-3.5 py-3 text-xs text-slate-400">
                          Nenhum cliente encontrado. O texto digitado será usado na venda.
                        </div>
                      ) : (
                        clientesFiltrados.map((cli) => (
                          <button
                            key={cli.id}
                            type="button"
                            onClick={() => selecionarClienteCadastrado(cli)}
                            className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-xs transition-colors cursor-pointer ${
                              clienteId === cli.id ? 'bg-sky-50/70 text-[#0F4C81] font-semibold' : 'text-slate-700'
                            }`}
                          >
                            <span className="truncate pr-2">{cli.nome_razao}</span>
                            {clienteId === cli.id && (
                              <span className="text-[10px] font-bold text-[#1B9C85] shrink-0">Selecionado</span>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Desconto [F4] (R$)</label>
                  <input
                    id="input-desconto"
                    type="text"
                    inputMode="decimal"
                    value={descontoStr}
                    onChange={(e) => setDescontoStr(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:outline-none focus:border-[#1B9C85] focus:ring-2 focus:ring-[#1B9C85]/15 transition-all"
                    placeholder="0,00"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Observações Internas</label>
                  <textarea
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-700 focus:bg-white focus:outline-none focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/15 transition-all resize-none"
                    rows="2"
                    placeholder="Ex: Retirada no balcão, observação de caixa..."
                  />
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-200/80 space-y-2.5">
                <div className="flex justify-between items-center text-xs font-medium text-slate-500">
                  <span>Subtotal</span>
                  <span className="text-sm font-semibold text-slate-700">{formatMoeda(subtotal)}</span>
                </div>

                {desconto > 0 && (
                  <div className="flex justify-between items-center text-xs font-semibold text-red-500">
                    <span>Desconto aplicado</span>
                    <span>- {formatMoeda(desconto)}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex justify-between items-baseline">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Total Final</span>
                  <span className="text-3xl font-extrabold text-[#1B9C85] tracking-tight">{formatMoeda(total)}</span>
                </div>

                <button
                  type="button"
                  onClick={abrirPagamentoValidado}
                  disabled={carrinho.length === 0 || isSaving}
                  className="w-full mt-3 py-3.5 px-4 bg-[#1B9C85] hover:bg-[#15806c] disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-bold text-sm tracking-wide shadow-sm transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSaving ? 'PROCESSANDO...' : 'COBRAR [F12]'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showPagamento && (
        <ModalPagamento
          isOpen={showPagamento}
          dadosIniciais={{
            cliente: cliente,
            cliente_id: clienteId,
            valor: total,
            descricao: (() => {
              const qtdTotal = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
              return `Venda Rápida (PDV) - ${qtdTotal} ${qtdTotal === 1 ? 'Item' : 'Itens'}`;
            })(),
            condicao_pagamento: 'avista',
            bloquearTipo: true,
            centro_custo: 'Vendas',
            permitirValorZero: true,
          }}
          onClose={() => setShowPagamento(false)}
          onSuccess={confirmarVendaPDV}
        />
      )}

      {reciboData && (
        <ImprimirReciboPDV
          dadosRecibo={reciboData}
          onClose={handleFecharRecibo}
        />
      )}
    </>
  );
}