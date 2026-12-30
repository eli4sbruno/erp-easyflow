import React, { useState, useEffect, useRef } from 'react';
import ModalNovoCliente from '@/modules/clientes/components/ModalNovoCliente';
import ModalPagamento from '@/modules/financeiro/components/ModalPagamento';
import { supabase } from '@/supabaseClient';
import { toast } from '@/services/feedback';
import { usePermissoes } from '@/contexts/PermissaoContext';

// --- Ícones ---
const CloseIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>;
const PlusIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>;
const TrashIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>;
const TagIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"></path></svg>;
const SearchIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>;
const OSIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>;
const UserAddIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"></path></svg>;
const TruckIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>;

const formatMoeda = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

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

const parseMoedaStrict = (raw) => {
  const texto = String(raw ?? '').trim().replace(/R\$/gi, '').replace(/\s+/g, '');
  if (!texto) return NaN;
  if (texto.includes(',')) {
    return Number(texto.replace(/\./g, '').replace(',', '.'));
  }
  if (/^\d{1,3}(\.\d{3})+$/.test(texto)) {
    return Number(texto.replace(/\./g, ''));
  }
  return Number(texto);
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const isCategoriaServico = (cat) => {
  const norm = String(cat || '').trim().toLowerCase();
  return norm === 'serviço' || norm === 'servico';
};

const formatarDecimalBR = (raw) => {
  const num = parseMoedaInput(raw);
  if (!num) return '';
  return num.toFixed(2).replace('.', ',');
};

const dataLocalISO = () => new Date().toLocaleDateString('en-CA');

const formatarNumeroPedido = (pedido) => {
  if (pedido?.numero_pedido != null) {
    return `#${String(pedido.numero_pedido).padStart(6, '0')}`;
  }
  if (!pedido?.id) return '';
  return `#${String(pedido.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`;
};

const isStatusEfetivado = (st) => {
  const normalizado = (st || '').toString().trim().toLowerCase();
  return normalizado === 'entregue' || normalizado === 'concluído' || normalizado === 'concluido';
};

const normalizarStatusCheckout = (st) => {
  if (st === 'Aguardando Aprovação' || st === 'Pronto' || st === 'Em Andamento') {
    return 'Em Produção';
  }
  return st || 'Orçamento';
};

export default function ModalPedidoVenda({ isOpen, onClose: propOnClose, onSuccess: propOnSuccess, pedidoSelecionado, clienteInicial }) {
  const { moduloAtivo } = usePermissoes();
  const permiteM2 = moduloAtivo('calculadora_m2');
  const [etapaAtual, setEtapaAtual] = useState(1);

  const [isNovoClienteOpen, setIsNovoClienteOpen] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [vendaGerada, setVendaGerada] = useState(null);
  const [statusAlvoCheckout, setStatusAlvoCheckout] = useState('Entregue');
  const [jaPossuiCobranca, setJaPossuiCobranca] = useState(false);
  const dataHoje = dataLocalISO();

  const salvandoRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  const [itensPedido, setItensPedido] = useState([]);
  const [produtoBusca, setProdutoBusca] = useState('');
  const [produtosSugeridos, setProdutosSugeridos] = useState([]);
  const [showSugestoesProduto, setShowSugestoesProduto] = useState(false);
  const [novoItemDesc, setNovoItemDesc] = useState('');
  const [novoItemQtd, setNovoItemQtd] = useState(1);
  const [novoItemValor, setNovoItemValor] = useState('');
  const [novoItemProdutoId, setNovoItemProdutoId] = useState(null);
  const [usarMedidasM2, setUsarMedidasM2] = useState(false);
  const [larguraM, setLarguraM] = useState('');
  const [alturaM, setAlturaM] = useState('');
  const [pecasM2, setPecasM2] = useState(1);

  // ESTADOS DA O.S EMBUTIDA
  const [gerarOSVinculada, setGerarOSVinculada] = useState(false);
  const [osDescricao, setOsDescricao] = useState('');
  const [osPrazo, setOsPrazo] = useState('');
  const [osResponsavel, setOsResponsavel] = useState('Elias Bruno');

  const [clienteBusca, setClienteBusca] = useState('');
  const [clienteTelefone, setClienteTelefone] = useState('');
  const [clienteEndereco, setClienteEndereco] = useState('');
  const [clientesSugeridos, setClientesSugeridos] = useState([]);
  const [showSugestoes, setShowSugestoes] = useState(false);
  const [clienteSelecionadoObj, setClienteSelecionadoObj] = useState(null);

  // LOGÍSTICA
  const [metodoEntrega, setMetodoEntrega] = useState('Balcão');
  const [enderecoEntrega, setEnderecoEntrega] = useState('');

  const [desconto, setDesconto] = useState('');
  const [status, setStatus] = useState('Orçamento');
  const [vendedor, setVendedor] = useState('Elias Bruno');
  const [condicaoPagamento, setCondicaoPagamento] = useState('À Vista');
  const [observacoes, setObservacoes] = useState('');
  const [dataPedido, setDataPedido] = useState(dataHoje);

  const subtotalCarrinho = round2(itensPedido.reduce((acc, item) => acc + (Number(item.qtd || 0) * Number(item.precoUnitario || 0)), 0));
  const valorDesconto = round2(Math.min(subtotalCarrinho, Math.max(0, parseMoedaInput(desconto))));
  const totalCarrinho = round2(Math.max(0, subtotalCarrinho - valorDesconto));

  const resetForm = () => {
    setEtapaAtual(1);
    setItensPedido([]); setProdutoBusca(''); setNovoItemDesc(''); setNovoItemValor(''); setNovoItemQtd(1); setNovoItemProdutoId(null);
    setProdutosSugeridos([]); setShowSugestoesProduto(false);
    setClientesSugeridos([]); setShowSugestoes(false);
    setClienteBusca(''); setClienteTelefone(''); setClienteEndereco(''); setClienteSelecionadoObj(null);
    setMetodoEntrega('Balcão'); setEnderecoEntrega('');
    setStatus('Orçamento'); setDesconto(''); setObservacoes(''); setCondicaoPagamento('À Vista');
    setVendedor('Elias Bruno'); setDataPedido(dataLocalISO());
    salvandoRef.current = false;
    setIsSaving(false);

    setGerarOSVinculada(false); setOsDescricao(''); setOsPrazo(''); setOsResponsavel('Elias Bruno');
    setVendaGerada(null);
    setStatusAlvoCheckout('Entregue');
    setJaPossuiCobranca(false);
  };

  useEffect(() => {
    if (!gerarOSVinculada && status === 'Em Produção') {
      setStatus('Orçamento');
    }
  }, [gerarOSVinculada, status]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelado = false;

    const carregarDetalhesDoPedido = async () => {
      if (!pedidoSelecionado?.id) return;

      const [resItens, resOS, resTrans] = await Promise.all([
        Array.isArray(pedidoSelecionado.itens) && pedidoSelecionado.itens.length > 0
          ? Promise.resolve({ data: null, error: null })
          : supabase
              .from('itens_venda')
              .select('id, produto_id, descricao, quantidade, preco_unitario')
              .eq('venda_id', pedidoSelecionado.id),
        supabase
          .from('producao')
          .select('id, descricao_solicitacao, descricao, data_conclusao, responsavel, status')
          .eq('venda_id', pedidoSelecionado.id),
        supabase
          .from('transacoes')
          .select('id, status')
          .eq('venda_id', pedidoSelecionado.id),
      ]);

      if (cancelado) return;

      if (!resItens.error && resItens.data) {
        setItensPedido(
          resItens.data.map((i) => ({
            id: i.id,
            produto_id: i.produto_id,
            descricao: i.descricao,
            qtd: Number(i.quantidade || 1),
            precoUnitario: Number(i.preco_unitario || 0),
          }))
        );
      }

      if (!resOS.error && resOS.data) {
        const osAtiva = resOS.data.find((o) => String(o.status || '').trim().toLowerCase() !== 'cancelada');
        if (osAtiva) {
          setGerarOSVinculada(true);
          setOsDescricao(osAtiva.descricao_solicitacao || osAtiva.descricao || '');
          setOsPrazo(osAtiva.data_conclusao ? String(osAtiva.data_conclusao).slice(0, 10) : '');
          setOsResponsavel(osAtiva.responsavel || 'Elias Bruno');
        }
      }

      if (!resTrans.error && resTrans.data) {
        const temAtiva = resTrans.data.some((t) => {
          const st = String(t.status || '').trim().toLowerCase();
          return st !== 'cancelado' && st !== 'cancelada' && st !== 'estornado';
        });
        setJaPossuiCobranca(temAtiva);
      }
    };

    if (pedidoSelecionado && pedidoSelecionado.id) {
      setEtapaAtual(1);
      setItensPedido(pedidoSelecionado.itens || []);
      setProdutoBusca(''); setNovoItemDesc(''); setNovoItemValor(''); setNovoItemQtd(1); setNovoItemProdutoId(null);
      setProdutosSugeridos([]); setShowSugestoesProduto(false);
      setClientesSugeridos([]); setShowSugestoes(false);
      setOsDescricao(''); setOsPrazo(''); setOsResponsavel(pedidoSelecionado.vendedor || 'Elias Bruno');
      setJaPossuiCobranca(false);

      setClienteBusca(pedidoSelecionado.clientes?.nome_razao || pedidoSelecionado.cliente || '');
      setClienteTelefone(pedidoSelecionado.clientes?.telefone || '');
      setClienteEndereco(pedidoSelecionado.endereco_entrega || '');
      if (pedidoSelecionado.cliente_id) {
        setClienteSelecionadoObj({
          id: pedidoSelecionado.cliente_id,
          nome_razao: pedidoSelecionado.clientes?.nome_razao || pedidoSelecionado.cliente || '',
        });
      } else {
        setClienteSelecionadoObj(null);
      }
      const temOS = Boolean(pedidoSelecionado.tem_os);
      setGerarOSVinculada(temOS);
      const stNorm = normalizarStatusCheckout(pedidoSelecionado.status);
      setStatus(stNorm === 'Em Produção' && !temOS ? 'Orçamento' : stNorm);
      setDesconto(formatarDecimalBR(pedidoSelecionado.desconto));
      setVendedor(pedidoSelecionado.vendedor || 'Elias Bruno');
      setDataPedido(
        pedidoSelecionado.data ? String(pedidoSelecionado.data).slice(0, 10) : dataLocalISO()
      );
      setMetodoEntrega(pedidoSelecionado.metodo_entrega || 'Balcão');
      setEnderecoEntrega(pedidoSelecionado.endereco_entrega || '');
      setObservacoes(pedidoSelecionado.observacoes || '');
      setCondicaoPagamento(pedidoSelecionado.condicao_pagamento || 'À Vista');
      setVendaGerada(pedidoSelecionado);

      carregarDetalhesDoPedido();
    } else {
      resetForm();
      if (clienteInicial) {
        const nomeIni = clienteInicial.nome_razao || clienteInicial.nome || '';
        const telIni = clienteInicial.telefone || clienteInicial.tel || '';
        const endIni = clienteInicial.logradouro || '';
        setClienteBusca(nomeIni);
        setClienteTelefone(telIni);
        setClienteEndereco(endIni);
        setEnderecoEntrega(endIni);
        if (clienteInicial.id) {
          setClienteSelecionadoObj(clienteInicial);
        }
      }
    }

    return () => {
      cancelado = true;
    };
  }, [pedidoSelecionado, clienteInicial, isOpen]);

  const fecharSugestoes = () => {
    setShowSugestoes(false);
    setShowSugestoesProduto(false);
  };

  const buscarProdutos = async (termo) => {
    setProdutoBusca(termo); setNovoItemDesc(termo); setNovoItemProdutoId(null);
    if (termo.length < 2) { setProdutosSugeridos([]); setShowSugestoesProduto(false); return; }

    const { data } = await supabase.from('produtos').select('id, nome, preco_venda, unidade_medida').eq('ativo', true).ilike('nome', `%${termo}%`).limit(5);
    if (data) { setProdutosSugeridos(data); setShowSugestoesProduto(true); }
  };

  const selecionarProduto = (produto) => {
    setProdutoBusca(produto.nome);
    setNovoItemDesc(produto.nome);
    setNovoItemValor(formatarDecimalBR(produto.preco_venda));
    setNovoItemProdutoId(produto.id);
    const ehM2 = String(produto.unidade_medida || '').trim().toUpperCase() === 'M2';
    setUsarMedidasM2(ehM2);
    if (!ehM2) {
      setLarguraM('');
      setAlturaM('');
      setPecasM2(1);
    }
    setShowSugestoesProduto(false);
    document.getElementById('input-qtd')?.focus();
  };

  const recalcularQtdM2 = (larg, alt, pcs) => {
    const l = parseMoedaStrict(larg);
    const a = parseMoedaStrict(alt);
    const p = Number(pcs || 1);
    if (Number.isFinite(l) && l > 0 && Number.isFinite(a) && a > 0 && Number.isFinite(p) && p > 0) {
      const area = Math.round(l * a * p * 1000) / 1000;
      setNovoItemQtd(area);
    }
  };

  const adicionarItem = () => {
    if (!novoItemDesc.trim() || !String(novoItemValor).trim()) { toast.warning('Preencha descrição e valor.'); return; }
    const valorTratado = parseMoedaStrict(novoItemValor);
    if (!Number.isFinite(valorTratado) || valorTratado < 0) { toast.warning('Valor unitário inválido.'); return; }
    const qtdNum = Number(novoItemQtd);
    if (!Number.isFinite(qtdNum) || qtdNum <= 0) { toast.warning('Informe uma quantidade maior que zero.'); return; }

    let descricaoFinal = novoItemDesc.trim();
    if (usarMedidasM2) {
      const l = parseMoedaStrict(larguraM);
      const a = parseMoedaStrict(alturaM);
      const p = Number(pecasM2 || 1);
      if (Number.isFinite(l) && l > 0 && Number.isFinite(a) && a > 0) {
        const medidaFmt = `${l.toFixed(2).replace('.', ',')}m × ${a.toFixed(2).replace('.', ',')}m${p > 1 ? ` • ${p} un` : ''}`;
        if (!descricaoFinal.includes(medidaFmt)) {
          descricaoFinal = `${descricaoFinal} (${medidaFmt})`;
        }
      }
    }

    const carrinhoNovo = [...itensPedido, {
      id: Date.now(),
      produto_id: novoItemProdutoId,
      descricao: descricaoFinal,
      qtd: qtdNum,
      precoUnitario: round2(valorTratado),
    }];
    setItensPedido(carrinhoNovo);

    if (!osDescricao) {
      setOsDescricao(carrinhoNovo.map((i) => `${i.qtd}x ${i.descricao}`).join('\n'));
    }

    setNovoItemDesc(''); setProdutoBusca(''); setNovoItemValor(''); setNovoItemQtd(1); setNovoItemProdutoId(null);
    setUsarMedidasM2(false); setLarguraM(''); setAlturaM(''); setPecasM2(1);
    setShowSugestoesProduto(false);
    setProdutosSugeridos([]);
  };

  const removerItem = (id) => setItensPedido(itensPedido.filter((item) => item.id !== id));

  const buscarClientes = async (termo) => {
    setClienteBusca(termo);
    if (clienteSelecionadoObj && termo !== clienteSelecionadoObj?.nome_razao) setClienteSelecionadoObj(null);
    if (termo.length < 2) { setClientesSugeridos([]); setShowSugestoes(false); return; }
    const { data } = await supabase
      .from('clientes')
      .select('id, nome_razao, telefone, logradouro')
      .eq('ativo', true)
      .ilike('nome_razao', `%${termo}%`)
      .limit(5);
    if (data) { setClientesSugeridos(data); setShowSugestoes(true); }
  };

  const selecionarCliente = (cliente) => {
    setClienteBusca(cliente.nome_razao);
    setClienteTelefone(cliente.telefone || '');
    setClienteEndereco(cliente.logradouro || '');
    setEnderecoEntrega(cliente.logradouro || '');
    setClienteSelecionadoObj(cliente);
    setShowSugestoes(false);
  };

  const proximaEtapa = () => {
    if (etapaAtual === 1 && itensPedido.length === 0) { toast.warning('Adicione pelo menos um item ao pedido.'); return; }
    if (etapaAtual === 2 && !clienteBusca.trim()) { toast.warning('O nome do cliente é obrigatório.'); return; }
    if (etapaAtual === 2 && gerarOSVinculada && !osDescricao.trim()) { toast.warning('Preencha os Detalhes da Ordem de Serviço ou desmarque a opção.'); return; }
    if (etapaAtual === 2 && metodoEntrega !== 'Balcão' && !enderecoEntrega.trim()) { toast.warning('Preencha o endereço de entrega.'); return; }
    setEtapaAtual(etapaAtual + 1);
  };

  const voltarEtapa = () => setEtapaAtual(etapaAtual - 1);

  const verificarCobrancaExistente = async (vendaId) => {
    if (!vendaId) return false;
    const { data, error } = await supabase
      .from('transacoes')
      .select('id, status')
      .eq('venda_id', vendaId);

    if (error) {
      throw new Error(`Erro ao verificar cobranças existentes: ${error.message}`);
    }
    return (data || []).some((t) => {
      const st = String(t.status || '').trim().toLowerCase();
      return st !== 'cancelado' && st !== 'cancelada' && st !== 'estornado';
    });
  };

  const aplicarEfetivacaoEstoque = async (vendaId) => {
    const { data: itensInseridos, error: erroItens } = await supabase
      .from('itens_venda')
      .select('id, produto_id, quantidade, produtos(categoria)')
      .eq('venda_id', vendaId);

    if (erroItens) {
      throw new Error(`Erro ao consultar itens para baixa de estoque: ${erroItens.message}`);
    }

    if (itensInseridos?.length > 0) {
      for (const itemSalvo of itensInseridos) {
        if (!itemSalvo.produto_id || Number(itemSalvo.quantidade || 0) <= 0) continue;
        if (isCategoriaServico(itemSalvo.produtos?.categoria)) continue;
        const { error: erroLedger } = await supabase.rpc('registrar_evento_estoque', {
          p_produto_id: itemSalvo.produto_id,
          p_delta: -Math.abs(Number(itemSalvo.quantidade)),
          p_origem_tipo: 'VENDA',
          p_origem_id: String(vendaId),
          p_deposito_id: null,
          p_idempotency_key: `venda:${vendaId}:item:${itemSalvo.id}:baixa`,
          p_observacao: `Saída referente à efetivação do pedido #${String(vendaId).slice(0, 8)}`,
        });

        if (erroLedger && !String(erroLedger.message || '').toLowerCase().includes('duplicate')) {
          throw new Error(erroLedger.message);
        }
      }
    }
  };

  const confirmarCheckoutPosPagamento = async () => {
    const vendaId = vendaGerada?.id || pedidoSelecionado?.id;
    if (!vendaId) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error('Sessão expirada ao confirmar pedido.');

    const statusPos = statusAlvoCheckout === 'Em Produção' ? 'Em Produção' : 'Entregue';
    const { data: vendaAtualizada, error } = await supabase
      .from('vendas')
      .update({ status: statusPos })
      .eq('id', vendaId)
      .select()
      .single();

    if (error) {
      throw new Error(`Pagamento salvo, mas houve erro ao atualizar o status do pedido: ${error.message}`);
    }

    if (vendaAtualizada) {
      setVendaGerada(vendaAtualizada);
      setStatus(statusPos);
    }

    if (isStatusEfetivado(statusPos)) {
      await aplicarEfetivacaoEstoque(vendaId);
    }

    setJaPossuiCobranca(true);
    setShowCheckout(false);
    propOnSuccess && propOnSuccess();
    propOnClose();
  };

  const handleFinalizar = async (acao = 'salvar') => {
    if (salvandoRef.current || isSaving) return;
    salvandoRef.current = true;
    setIsSaving(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        toast.error('Sessão não encontrada. Faça login novamente.');
        return;
      }

      const currentId = vendaGerada?.id || pedidoSelecionado?.id;

      if (acao === 'checkout' && currentId) {
        const jaCobrado = await verificarCobrancaExistente(currentId);
        if (jaCobrado) {
          setJaPossuiCobranca(true);
          toast.warning('Este pedido já possui lançamento financeiro ativo. Use "Salvar Alterações" ou estorne o lançamento anterior antes de cobrar novamente.');
          return;
        }
      }

      let clienteId = clienteSelecionadoObj?.id;

      if (!clienteId) {
        const { data: novoCli, error: erroCli } = await supabase
          .from('clientes')
          .insert([{
            user_id: user.id,
            nome_razao: clienteBusca.trim(),
            telefone: clienteTelefone,
            logradouro: clienteEndereco,
            estagio_funil: 'Prospecção',
            status_temperatura: 'Frio',
          }])
          .select('id')
          .single();

        if (erroCli) {
          toast.error(`Erro ao cadastrar cliente: ${erroCli.message}`);
          return;
        }
        if (novoCli) {
          clienteId = novoCli.id;
          setClienteSelecionadoObj({ id: novoCli.id, nome_razao: clienteBusca.trim() });
        }
      }

      const statusNormalizado = normalizarStatusCheckout(status);
      const statusSeguro =
        statusNormalizado === 'Em Produção' && !gerarOSVinculada
          ? 'Orçamento'
          : statusNormalizado;

      const alvoCheckout = statusSeguro === 'Em Produção' ? 'Em Produção' : 'Entregue';
      setStatusAlvoCheckout(alvoCheckout);

      const statusAnterior = pedidoSelecionado?.status || vendaGerada?.status;
      const anteriorEfetivado = isStatusEfetivado(statusAnterior);

      // No checkout, nunca efetiva para 'Entregue' antes da confirmação do pagamento
      // (a menos que o pedido já estivesse efetivado anteriormente).
      const statusFinal =
        acao === 'checkout'
          ? (anteriorEfetivado ? statusAnterior : (statusAnterior && !isStatusEfetivado(statusAnterior) ? statusAnterior : 'Orçamento'))
          : statusSeguro;

      const resumoServicos = itensPedido.map((i) => `${i.qtd}x ${i.descricao}`).join(' | ');

      const dadosPedido = {
        user_id: user.id,
        cliente_id: clienteId,
        valor_total: totalCarrinho,
        desconto: valorDesconto,
        condicao_pagamento: condicaoPagamento,
        status: statusFinal,
        vendedor: vendedor,
        observacoes: observacoes,
        data: dataPedido || dataLocalISO(),
        servico: resumoServicos,
        metodo_entrega: metodoEntrega,
        endereco_entrega: metodoEntrega !== 'Balcão' ? enderecoEntrega : null,
      };

      let vendaSalva;
      let itensAntigosParaEstorno = [];

      if (currentId) {
        if (anteriorEfetivado) {
          const { data: itensAntigos, error: erroItensAntigos } = await supabase
            .from('itens_venda')
            .select('id, produto_id, quantidade, produtos(categoria)')
            .eq('venda_id', currentId);

          if (erroItensAntigos) {
            toast.error(`Erro ao consultar itens anteriores: ${erroItensAntigos.message}`);
            return;
          }
          itensAntigosParaEstorno = itensAntigos || [];
        }

        const { data, error } = await supabase
          .from('vendas')
          .update(dadosPedido)
          .eq('id', currentId)
          .select()
          .single();
        if (error) {
          toast.error(`Erro do banco de dados: ${error.message}`);
          return;
        }
        vendaSalva = data;

        if (anteriorEfetivado && itensAntigosParaEstorno.length > 0) {
          for (const antigo of itensAntigosParaEstorno) {
            if (!antigo.produto_id || Number(antigo.quantidade || 0) <= 0) continue;
            if (isCategoriaServico(antigo.produtos?.categoria)) continue;
            const { error: erroEstorno } = await supabase.rpc('registrar_evento_estoque', {
              p_produto_id: antigo.produto_id,
              p_delta: Math.abs(Number(antigo.quantidade)),
              p_origem_tipo: 'ESTORNO_VENDA',
              p_origem_id: String(currentId),
              p_deposito_id: null,
              p_idempotency_key: `venda:${currentId}:prod:${antigo.produto_id}:item:${antigo.id}:estorno_edicao`,
              p_observacao: `Estorno por edição do pedido ${formatarNumeroPedido(pedidoSelecionado || vendaGerada)}`,
            });
            if (erroEstorno && !String(erroEstorno.message || '').toLowerCase().includes('duplicate')) {
              toast.error(`Erro ao estornar estoque anterior: ${erroEstorno.message}`);
              return;
            }
          }
        }

        const { error: erroDeleteItens } = await supabase
          .from('itens_venda')
          .delete()
          .eq('venda_id', currentId);

        if (erroDeleteItens) {
          toast.error(`Erro ao atualizar itens anteriores da venda: ${erroDeleteItens.message}`);
          return;
        }
      } else {
        const { data, error } = await supabase
          .from('vendas')
          .insert([dadosPedido])
          .select()
          .single();
        if (error) {
          toast.error(`Erro do banco de dados: ${error.message}`);
          return;
        }
        vendaSalva = data;
      }

      setVendaGerada(vendaSalva);

      if (itensPedido.length > 0) {
        const payloadItens = itensPedido.map((item) => ({
          venda_id: vendaSalva.id,
          produto_id: item.produto_id || null,
          descricao: item.descricao,
          quantidade: item.qtd,
          preco_unitario: item.precoUnitario,
          user_id: user.id,
        }));

        const { error: erroItens } = await supabase
          .from('itens_venda')
          .insert(payloadItens);

        if (erroItens) {
          toast.error(`Erro ao salvar itens da venda: ${erroItens.message}`);
          return;
        }

        if (isStatusEfetivado(statusFinal)) {
          await aplicarEfetivacaoEstoque(vendaSalva.id);
        }
      }

      if (gerarOSVinculada) {
        const { data: osExistentes } = await supabase
          .from('producao')
          .select('id, status')
          .eq('venda_id', vendaSalva.id);

        const osAtiva = (osExistentes || []).find(
          (o) => String(o.status || '').trim().toLowerCase() !== 'cancelada'
        );

        if (!osAtiva) {
          const novaOS = {
            user_id: user.id,
            venda_id: vendaSalva.id,
            tipo_op: 'Cliente',
            data_abertura: dataLocalISO(),
            data_conclusao: osPrazo || null,
            solicitante_nome: clienteBusca,
            descricao_solicitacao: osDescricao || resumoServicos,
            descricao: osDescricao || resumoServicos,
            responsavel: osResponsavel || vendedor,
            status: 'Pendente',
            observacoes: observacoes,
            tipo_assinatura: 'manual',
            materiais_utilizados: '[]',
          };

          const { error: errorOS } = await supabase.from('producao').insert([novaOS]);
          if (errorOS) {
            console.error('Aviso: Falha ao gerar a O.S vinculada.', errorOS);
            toast.warning(`Pedido salvo, mas houve erro ao gerar a O.S vinculada: ${errorOS.message}`);
          }
        }
      }

      if (acao === 'checkout') {
        setShowCheckout(true);
      } else {
        propOnSuccess && propOnSuccess();
        propOnClose();
      }
    } catch (err) {
      toast.error(`Erro ao finalizar pedido: ${err.message}`);
    } finally {
      salvandoRef.current = false;
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9995] flex items-center justify-center p-4 sm:p-6" onClick={fecharSugestoes}>
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in" onClick={(e) => e.stopPropagation()}>

          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
            <h3 className="text-xl font-bold text-[#0F4C81]">
              {pedidoSelecionado?.id ? `Pedido ${formatarNumeroPedido(pedidoSelecionado)}` : 'Nova Venda'}
            </h3>

            <div className="hidden sm:flex items-center gap-2">
              <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${etapaAtual >= 1 ? 'bg-[#1B9C85] text-white' : 'bg-slate-100 text-slate-400'}`}>1</span>
              <div className={`w-8 h-1 rounded ${etapaAtual >= 2 ? 'bg-[#1B9C85]' : 'bg-slate-100'}`}></div>
              <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${etapaAtual >= 2 ? 'bg-[#1B9C85] text-white' : 'bg-slate-100 text-slate-400'}`}>2</span>
              <div className={`w-8 h-1 rounded ${etapaAtual >= 3 ? 'bg-[#1B9C85]' : 'bg-slate-100'}`}></div>
              <span className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${etapaAtual >= 3 ? 'bg-[#1B9C85] text-white' : 'bg-slate-100 text-slate-400'}`}>3</span>
            </div>
            <button onClick={propOnClose} className="text-slate-400 hover:text-slate-600"><CloseIcon /></button>
          </div>

          <div className="p-6 overflow-y-auto custom-scrollbar flex-1 bg-slate-50/50">

            {/* ETAPA 1 */}
            {etapaAtual === 1 && (
              <div className="space-y-6 animate-fade-in">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h4 className="text-lg font-bold text-slate-800">Itens do Pedido</h4>
                  {(permiteM2 || usarMedidasM2) && (
                    <button
                      type="button"
                      onClick={() => setUsarMedidasM2((prev) => !prev)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        usarMedidasM2
                          ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                          : 'bg-white text-[#0F4C81] border-slate-200 hover:bg-blue-50'
                      }`}
                    >
                      {usarMedidasM2 ? 'Ocultar cálculo m²' : 'Calcular por m² (L × A)'}
                    </button>
                  )}
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3 relative">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-500 mb-1 flex items-center gap-1"><TagIcon /> Buscar Produto/Serviço</label>
                      <input type="text" value={produtoBusca} onChange={(e) => buscarProdutos(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionarItem()} className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#1B9C85]" placeholder="Digite para buscar do estoque ou criar novo..." />

                      {showSugestoesProduto && produtosSugeridos.length > 0 && (
                        <div className="absolute top-full left-0 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden max-h-60 overflow-y-auto">
                          {produtosSugeridos.map((p) => (
                            <div key={p.id} onClick={() => selecionarProduto(p)} className="px-4 py-2.5 hover:bg-slate-50 cursor-pointer border-b border-slate-50 flex justify-between items-center">
                              <div>
                                <div className="font-bold text-slate-800 text-sm">{p.nome}</div>
                                <div className="text-[11px] text-slate-500 uppercase">Unidade: {p.unidade_medida}</div>
                              </div>
                              <div className="text-sm font-semibold text-[#1B9C85]">Valor Unit: {formatMoeda(p.preco_venda)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="w-full sm:w-24">
                      <label className="block text-xs font-medium text-slate-500 mb-1">
                        {usarMedidasM2 ? 'Área (m²)' : 'Qtd'}
                      </label>
                      <input id="input-qtd" type="number" step="any" min="0.01" value={novoItemQtd} onChange={(e) => setNovoItemQtd(e.target.value)} className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#1B9C85]" />
                    </div>
                    <div className="w-full sm:w-32">
                      <label className="block text-xs font-medium text-slate-500 mb-1">
                        {usarMedidasM2 ? 'R$ / m²' : 'Vlr. Unitário (R$)'}
                      </label>
                      <input type="text" value={novoItemValor} onChange={(e) => setNovoItemValor(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionarItem()} placeholder="0,00" className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#1B9C85]" />
                    </div>
                    <div className="flex items-end">
                      <button type="button" onClick={adicionarItem} className="w-full sm:w-auto px-5 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-lg text-sm font-bold transition-colors flex items-center justify-center gap-1 shadow-sm"><PlusIcon /> Add</button>
                    </div>
                  </div>

                  {usarMedidasM2 && (
                    <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-blue-50/40 p-3 rounded-lg">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F4C81] mb-1">Largura (m)</label>
                        <input
                          type="text"
                          value={larguraM}
                          onChange={(e) => {
                            setLarguraM(e.target.value);
                            recalcularQtdM2(e.target.value, alturaM, pecasM2);
                          }}
                          placeholder="Ex: 1,20"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F4C81] mb-1">Altura (m)</label>
                        <input
                          type="text"
                          value={alturaM}
                          onChange={(e) => {
                            setAlturaM(e.target.value);
                            recalcularQtdM2(larguraM, e.target.value, pecasM2);
                          }}
                          placeholder="Ex: 0,80"
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F4C81] mb-1">Qtd de Peças</label>
                        <input
                          type="number"
                          min="1"
                          value={pecasM2}
                          onChange={(e) => {
                            setPecasM2(e.target.value);
                            recalcularQtdM2(larguraM, alturaM, e.target.value);
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm text-slate-600">
                    <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold border-b border-slate-200">
                      <tr>
                        <th className="px-5 py-4">Item</th>
                        <th className="px-5 py-4 text-center">Qtd</th>
                        <th className="px-5 py-4 text-right">Preço Unit.</th>
                        <th className="px-5 py-4 text-right">Subtotal</th>
                        <th className="px-5 py-4 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {itensPedido.length === 0 ? (
                        <tr><td colSpan="5" className="px-5 py-12 text-center text-slate-400">Carrinho vazio. Adicione itens acima.</td></tr>
                      ) : (
                        itensPedido.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-medium text-slate-800">
                              {item.descricao}
                              {item.produto_id && <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-bold bg-[#1B9C85]/10 text-[#1B9C85] border border-[#1B9C85]/20 uppercase">Estoque</span>}
                            </td>
                            <td className="px-5 py-3 text-center">{item.qtd}</td>
                            <td className="px-5 py-3 text-right">{formatMoeda(item.precoUnitario)}</td>
                            <td className="px-5 py-3 text-right font-bold text-[#0F4C81]">{formatMoeda(item.qtd * item.precoUnitario)}</td>
                            <td className="px-5 py-3 text-center">
                              <button type="button" onClick={() => removerItem(item.id)} className="text-slate-400 hover:text-red-500 transition-colors"><TrashIcon /></button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 2 - CLIENTE, O.S E LOGÍSTICA */}
            {etapaAtual === 2 && (
              <div className="space-y-6 animate-fade-in max-w-2xl mx-auto">
                <div className="flex justify-between items-end mb-2">
                  <h4 className="text-lg font-bold text-slate-800">Dados do Pedido</h4>
                  <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-blue-50 shadow-sm transition-colors">
                    <input type="checkbox" checked={gerarOSVinculada} onChange={(e) => setGerarOSVinculada(e.target.checked)} className="rounded text-[#0F4C81] focus:ring-[#0F4C81] w-4 h-4" />
                    <span className="text-sm font-semibold text-[#0F4C81] select-none flex items-center gap-1"><OSIcon /> Exige Ordem de Serviço (O.S)</span>
                  </label>
                </div>

                <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-6">

                  {/* DADOS DO CLIENTE */}
                  <div className="space-y-4">
                    <div className="relative">
                      <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center gap-1"><SearchIcon /> Buscar ou Cadastrar Cliente *</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <input type="text" value={clienteBusca} onChange={(e) => buscarClientes(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1B9C85] font-medium text-slate-800" placeholder="Ex: Cliente ou Empresa Ltda" />
                          {showSugestoes && clientesSugeridos.length > 0 && (
                            <div className="absolute top-full left-0 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl z-50 overflow-hidden max-h-60 overflow-y-auto">
                              {clientesSugeridos.map((c) => (
                                <div key={c.id} onClick={() => selecionarCliente(c)} className="px-4 py-3 hover:bg-slate-50 cursor-pointer border-b border-slate-50 flex flex-col gap-1">
                                  <span className="text-sm font-bold text-slate-800">{c.nome_razao}</span>
                                  <span className="text-xs text-slate-500">{c.telefone || 'Sem telefone'}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <button type="button" onClick={() => setIsNovoClienteOpen(true)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-3 rounded-lg text-sm font-medium transition-colors border border-slate-200 shrink-0 flex items-center gap-1"><UserAddIcon /> Novo</button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">WhatsApp / Telefone</label>
                      <input type="text" value={clienteTelefone} onChange={(e) => setClienteTelefone(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1B9C85]" placeholder="(00) 00000-0000" />
                    </div>
                  </div>

                  {/* BLOCO DA O.S EMBUTIDA */}
                  {gerarOSVinculada && (
                    <div className="pt-5 border-t border-slate-100 animate-fade-in">
                      <h5 className="text-sm font-bold text-[#0F4C81] mb-3 flex items-center gap-2">
                        <OSIcon /> Detalhes da Ordem de Serviço
                      </h5>
                      <div className="space-y-4 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Descrição do Serviço (Arte, medidas, acabamento) *</label>
                          <textarea
                            value={osDescricao}
                            onChange={(e) => setOsDescricao(e.target.value)}
                            className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] custom-scrollbar"
                            rows="2"
                            placeholder="Descreva o que será produzido..."
                          ></textarea>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Prazo de Entrega (Agenda)</label>
                            <input
                              type="date"
                              value={osPrazo}
                              onChange={(e) => setOsPrazo(e.target.value)}
                              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Responsável</label>
                            <input
                              type="text"
                              value={osResponsavel}
                              onChange={(e) => setOsResponsavel(e.target.value)}
                              className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* BLOCO DE LOGÍSTICA */}
                  <div className="pt-5 border-t border-slate-100">
                    <h5 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2"><TruckIcon /> Logística e Entrega</h5>
                    <div className="flex flex-wrap gap-3 mb-4">
                      <label className={`flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer transition-colors ${metodoEntrega === 'Balcão' ? 'bg-[#1B9C85]/10 border-[#1B9C85] text-[#1B9C85] font-bold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                        <input type="radio" value="Balcão" checked={metodoEntrega === 'Balcão'} onChange={(e) => setMetodoEntrega(e.target.value)} className="hidden" />
                        Retirada no Balcão
                      </label>
                      <label className={`flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer transition-colors ${metodoEntrega === 'Motoboy' ? 'bg-[#1B9C85]/10 border-[#1B9C85] text-[#1B9C85] font-bold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                        <input type="radio" value="Motoboy" checked={metodoEntrega === 'Motoboy'} onChange={(e) => setMetodoEntrega(e.target.value)} className="hidden" />
                        Via Motoboy
                      </label>
                      <label className={`flex items-center gap-2 px-4 py-2 border rounded-lg cursor-pointer transition-colors ${metodoEntrega === 'Correios' ? 'bg-[#1B9C85]/10 border-[#1B9C85] text-[#1B9C85] font-bold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                        <input type="radio" value="Correios" checked={metodoEntrega === 'Correios'} onChange={(e) => setMetodoEntrega(e.target.value)} className="hidden" />
                        Correios
                      </label>
                    </div>

                    {metodoEntrega !== 'Balcão' && (
                      <div className="animate-fade-in">
                        <label className="block text-sm font-medium text-slate-700 mb-1">Endereço Exato de Entrega *</label>
                        <textarea value={enderecoEntrega} onChange={(e) => setEnderecoEntrega(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#1B9C85] text-sm custom-scrollbar" rows="2" placeholder="Rua, Número, Bairro, Cidade - Ponto de Referência"></textarea>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* ETAPA 3 */}
            {etapaAtual === 3 && (
              <div className="space-y-6 animate-fade-in">
                <h4 className="text-lg font-bold text-slate-800 mb-2">Checkout e Fechamento</h4>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 space-y-4 bg-white p-6 rounded-xl border border-slate-200 shadow-sm h-fit">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Status Final</label>
                        <select
                          value={status}
                          onChange={(e) => setStatus(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg font-bold text-slate-700 focus:outline-none focus:border-[#0F4C81]"
                        >
                          <option value="Orçamento">Orçamento</option>
                          {gerarOSVinculada && (
                            <option value="Em Produção">Aprovado / Em Produção</option>
                          )}
                          <option value="Entregue">Entregue</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Pagamento Acordado</label>
                        <select value={condicaoPagamento} onChange={(e) => setCondicaoPagamento(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-medium focus:outline-none focus:border-[#0F4C81]">
                          <option value="À Vista">À Vista Total</option>
                          <option value="50% Entrada / 50% Entrega">50% Sinal / 50% Entrega</option>
                          <option value="Faturado (Boleto)">Faturado (Boleto)</option>
                          <option value="Pagamento na Retirada">Pagamento na Retirada</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data do Pedido</label>
                        <input
                          type="date"
                          value={dataPedido}
                          onChange={(e) => setDataPedido(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Vendedor</label>
                        <input
                          type="text"
                          value={vendedor}
                          onChange={(e) => setVendedor(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Notas do Pedido</label>
                      <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-[#0F4C81] custom-scrollbar" rows="3" placeholder="Informações extras..."></textarea>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-slate-800 p-6 rounded-xl border border-slate-700 shadow-xl flex flex-col justify-between text-white">
                    <div>
                      <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-6">Resumo Financeiro</h5>
                      <div className="space-y-4">
                        <div className="flex justify-between items-center text-slate-300 font-medium">
                          <span>Subtotal ({itensPedido.length} itens)</span>
                          <span>{formatMoeda(subtotalCarrinho)}</span>
                        </div>
                        <div className="flex justify-between items-center text-slate-300 font-medium border-b border-slate-700 pb-4">
                          <span>Desconto (R$)</span>
                          <input type="text" placeholder="0,00" value={desconto} onChange={(e) => setDesconto(e.target.value)} className="w-24 text-right px-2 py-1 bg-slate-900 border border-slate-600 rounded text-red-400 font-bold focus:outline-none focus:border-red-500" />
                        </div>
                        <div className="flex justify-between items-end pt-2">
                          <span className="font-medium text-slate-300">Total a Pagar</span>
                          <span className="text-4xl font-bold text-[#1B9C85]">{formatMoeda(totalCarrinho)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-8 space-y-3">
                      {status === 'Orçamento' || jaPossuiCobranca ? (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleFinalizar('salvar')}
                          className="w-full py-3.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg font-bold transition-colors"
                        >
                          {isSaving ? 'Salvando...' : jaPossuiCobranca ? 'Salvar Alterações do Pedido' : 'Apenas Salvar Pedido'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleFinalizar('checkout')}
                            className="w-full py-3.5 bg-[#1B9C85] hover:bg-[#15806c] disabled:opacity-50 text-white rounded-lg font-bold shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2"
                          >
                            {isSaving ? 'Processando...' : 'Finalizar e Cobrar Agora'}
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3"></path></svg>
                          </button>
                          {(vendaGerada?.id || pedidoSelecionado?.id) && (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleFinalizar('salvar')}
                              className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 rounded-lg text-sm font-semibold transition-colors"
                            >
                              {isSaving ? 'Salvando...' : 'Salvar sem Cobrar Agora'}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0 flex items-center justify-between">
            {etapaAtual > 1 ? (
              <button type="button" onClick={voltarEtapa} className="px-5 py-2.5 text-slate-600 hover:bg-slate-200 font-bold rounded-lg transition-colors">← Voltar</button>
            ) : (
              <button type="button" onClick={propOnClose} className="px-5 py-2.5 text-red-500 hover:bg-red-50 font-bold rounded-lg transition-colors">Cancelar</button>
            )}
            {etapaAtual < 3 && (
              <button type="button" onClick={proximaEtapa} className="px-8 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white font-bold rounded-lg shadow-sm transition-transform active:scale-95">Próximo Passo →</button>
            )}
          </div>

        </div>
      </div>

      <div className="relative z-[10000]">
        <ModalNovoCliente isOpen={isNovoClienteOpen} onClose={() => setIsNovoClienteOpen(false)} />
        {showCheckout && (
          <ModalPagamento
            isOpen={showCheckout}
            dadosIniciais={{
              venda_id: vendaGerada?.id,
              cliente: clienteBusca,
              valor: totalCarrinho,
              descricao: `Pedido ${formatarNumeroPedido(vendaGerada)}`,
              condicao_pagamento: condicaoPagamento,
              permitirValorZero: true,
              bloquearTipo: true,
              centro_custo: 'Vendas',
            }}
            onClose={() => {
              setShowCheckout(false);
            }}
            onSuccess={confirmarCheckoutPosPagamento}
          />
        )}
      </div>
    </>
  );
}