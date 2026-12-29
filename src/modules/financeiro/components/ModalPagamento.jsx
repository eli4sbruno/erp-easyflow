import React, { useState, useEffect, useRef } from 'react';
import { supabase } from "@/supabaseClient";
import { toast } from "@/services/feedback";

// Ícones
const CloseIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>;
const PixIcon = () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm1.88 15.46l-2.83-2.83a1.49 1.49 0 00-2.12 0l-2.83 2.83a1.49 1.49 0 01-2.12-2.12l2.83-2.83c.58.59 1.54.59 2.12 0l2.83-2.83a1.49 1.49 0 012.12 2.12l-2.83 2.83a1.49 1.49 0 000 2.12l2.83 2.83a1.49 1.49 0 01-2.12 2.12z"></path></svg>;
const CardIcon = () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"></path></svg>;
const CashIcon = () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>;
const CheckIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>;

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

const dataLocalISO = (baseDate = new Date()) => {
  const ano = baseDate.getFullYear();
  const mes = String(baseDate.getMonth() + 1).padStart(2, '0');
  const dia = String(baseDate.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const categoriasReceita = ['Venda de Produtos', 'Prestação de Serviços', 'Rendimentos', 'Outras Receitas'];
const categoriasDespesa = ['Fornecedores', 'Impostos e Taxas', 'Folha de Pagamento', 'Manutenção', 'Marketing', 'Outras Despesas'];
const centrosCustoList = ['Administrativo', 'Produção', 'Vendas', 'Marketing', 'Logística'];

export default function ModalPagamento({ isOpen, onClose, onSuccess, dadosIniciais }) {
  const [tipoTransacao, setTipoTransacao] = useState('receita');
  const [entidade, setEntidade] = useState('');
  const [valorTotalStr, setValorTotalStr] = useState('');
  const [condicaoPagamento, setCondicaoPagamento] = useState('avista');
  const [categoria, setCategoria] = useState(categoriasReceita[0]);
  const [centroCusto, setCentroCusto] = useState('Administrativo');

  // Estados para o Carrinho Multi-Pagamentos
  const [formaPagamento, setFormaPagamento] = useState('PIX');
  const [valorRecebidoStr, setValorRecebidoStr] = useState('');
  const [pagamentosAdicionados, setPagamentosAdicionados] = useState([]);

  const faturandoRef = useRef(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const isReceita = tipoTransacao === 'receita';
  const categoriasAtuais = isReceita ? categoriasReceita : categoriasDespesa;
  const bloquearTipo = Boolean(dadosIniciais?.venda_id || dadosIniciais?.bloquearTipo);

  useEffect(() => {
    setCategoria(isReceita ? categoriasReceita[0] : categoriasDespesa[0]);
  }, [isReceita]);

  useEffect(() => {
    if (isOpen) {
      const temValorInicial = dadosIniciais?.valor !== undefined && dadosIniciais?.valor !== null;
      const vlr = Math.max(0, round2(Number(dadosIniciais?.valor) || 0));
      const vlrFormatado = temValorInicial ? vlr.toFixed(2).replace('.', ',') : '';

      setEntidade(dadosIniciais?.cliente || '');
      setValorTotalStr(vlrFormatado);

      const condRaw = String(dadosIniciais?.condicao_pagamento || '').trim();
      let condicaoHerdada = 'avista';
      if (condRaw === '50% Entrada / 50% Entrega' || condRaw === 'sinal_entrega') {
        condicaoHerdada = 'sinal_entrega';
      } else if (condRaw === 'Faturado (Boleto)' || condRaw === 'Pagamento na Retirada' || condRaw === 'pendente') {
        condicaoHerdada = 'pendente';
      }
      setCondicaoPagamento(condicaoHerdada);

      const recebidoInicial = condicaoHerdada === 'sinal_entrega' ? round2(vlr / 2) : condicaoHerdada === 'pendente' ? 0 : vlr;
      setValorRecebidoStr(temValorInicial && recebidoInicial > 0 ? recebidoInicial.toFixed(2).replace('.', ',') : '');

      if (dadosIniciais?.venda_id || dadosIniciais?.bloquearTipo) {
        setTipoTransacao('receita');
        setCategoria('Venda de Produtos');
        setCentroCusto(dadosIniciais?.centro_custo || 'Vendas');
      } else {
        setTipoTransacao('receita');
        setCategoria(categoriasReceita[0]);
        setCentroCusto(dadosIniciais?.centro_custo || 'Administrativo');
      }

      setFormaPagamento('PIX');
      setPagamentosAdicionados([]);
      faturandoRef.current = false;
      setIsProcessing(false);
    }
  }, [isOpen, dadosIniciais]);

  // Matemáticas Principais
  const valorTotalNum = round2(parseMoedaInput(valorTotalStr));
  const valorEsperadoGeral =
    condicaoPagamento === 'sinal_entrega'
      ? round2(valorTotalNum / 2)
      : condicaoPagamento === 'pendente'
        ? 0
        : valorTotalNum;
  const valorRestanteSinal = condicaoPagamento === 'sinal_entrega' ? round2(valorTotalNum - valorEsperadoGeral) : 0;

  const totalJaAdicionado = round2(pagamentosAdicionados.reduce((acc, p) => acc + p.valor, 0));
  const valorRestante = round2(valorEsperadoGeral - totalJaAdicionado);

  const valorInputNum = round2(parseMoedaInput(valorRecebidoStr));

  // Troco só é calculado se o usuário usar Dinheiro ou Cheque e der um valor maior que o restante
  const calcularTroco = (formaPagamento === 'Dinheiro' || formaPagamento === 'Cheque');
  const troco = calcularTroco && valorInputNum > valorRestante ? round2(valorInputNum - valorRestante) : 0;
  const faltaInput = valorInputNum < valorRestante ? round2(valorRestante - valorInputNum) : 0;

  const handleAlterarValorTotal = (novoTexto) => {
    setValorTotalStr(novoTexto);
    const novoTotal = round2(parseMoedaInput(novoTexto));
    setPagamentosAdicionados([]);
    const novoEsperado =
      condicaoPagamento === 'sinal_entrega'
        ? round2(novoTotal / 2)
        : condicaoPagamento === 'pendente'
          ? 0
          : novoTotal;
    setValorRecebidoStr(novoEsperado > 0 ? novoEsperado.toFixed(2).replace('.', ',') : '');
  };

  // Atualizações de UI (Mudança de Condição ou Forma de Pagamento)
  const handleMudarCondicao = (condicao) => {
    setCondicaoPagamento(condicao);
    setPagamentosAdicionados([]);
    const novoEsperado =
      condicao === 'sinal_entrega'
        ? round2(valorTotalNum / 2)
        : condicao === 'pendente'
          ? 0
          : valorTotalNum;
    setValorRecebidoStr(novoEsperado > 0 ? novoEsperado.toFixed(2).replace('.', ',') : '');
  };

  const handleMudarFormaPagamento = (forma) => {
    setFormaPagamento(forma);
    setValorRecebidoStr(valorRestante > 0 ? valorRestante.toFixed(2).replace('.', ',') : '');
  };

  const adicionarPagamentoParcial = () => {
    if (valorInputNum <= 0) return;

    const valorAplicado = Math.min(valorInputNum, valorRestante);
    setPagamentosAdicionados([...pagamentosAdicionados, {
      forma: formaPagamento,
      valor: valorAplicado
    }]);

    const novoRestante = round2(valorRestante - valorAplicado);
    setValorRecebidoStr(novoRestante > 0 ? novoRestante.toFixed(2).replace('.', ',') : '');
  };

  const removerPagamento = (index) => {
    const novaLista = [...pagamentosAdicionados];
    const itemRemovido = novaLista.splice(index, 1)[0];
    setPagamentosAdicionados(novaLista);

    const novoRestante = round2(valorRestante + itemRemovido.valor);
    setValorRecebidoStr(novoRestante > 0 ? novoRestante.toFixed(2).replace('.', ',') : '');
  };

  // Finalização do Faturamento (responsabilidade restrita a transacoes)
  const handleFaturar = async () => {
    if (faturandoRef.current || isProcessing) return;
    faturandoRef.current = true;
    setIsProcessing(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        toast.error("Sessão expirada. Faça login novamente.");
        return;
      }
      const permitirZero = Boolean(dadosIniciais?.permitirValorZero && valorTotalNum === 0);
      if (!entidade.trim() || !categoria || (!permitirZero && valorTotalNum <= 0)) {
        toast.warning("Preencha cliente/fornecedor, um valor maior que zero e o plano de contas.");
        return;
      }

      if (valorRestante < 0) {
        toast.warning("A soma dos pagamentos parciais excede o valor esperado. Remova ou ajuste os pagamentos.");
        return;
      }

      const novasTransacoes = [];
      const hoje = dataLocalISO();

      const baseTransacao = {
        user_id: user.id,
        venda_id: dadosIniciais?.venda_id || null,
        cliente: entidade.trim(),
        tipo: tipoTransacao,
        categoria: categoria,
        centro_custo: centroCusto,
        descricao: dadosIniciais?.descricao || (isReceita ? 'Receita Direta' : 'Despesa Direta')
      };

      if (condicaoPagamento === 'pendente') {
        const dataFutura = new Date();
        dataFutura.setDate(dataFutura.getDate() + 15);
        novasTransacoes.push({
          ...baseTransacao,
          forma_pagamento: dadosIniciais?.condicao_pagamento || 'Faturado',
          descricao: `${baseTransacao.descricao} (${dadosIniciais?.condicao_pagamento || 'A Prazo'})`,
          valor: valorTotalNum,
          data_vencimento: dataLocalISO(dataFutura),
          status: 'Pendente'
        });
      } else if (permitirZero && valorTotalNum === 0) {
        novasTransacoes.push({
          ...baseTransacao,
          forma_pagamento: 'Desconto 100%',
          descricao: `${baseTransacao.descricao} - Bonificado`,
          valor: 0,
          data_vencimento: hoje,
          data_pagamento: hoje,
          status: 'Pago'
        });
      } else {
        const pagamentosFinais = [...pagamentosAdicionados];

        if (valorRestante > 0) {
          if (valorInputNum >= valorRestante) {
            pagamentosFinais.push({ forma: formaPagamento, valor: valorRestante });
          } else {
            toast.warning("O valor inserido é menor que o saldo restante. Clique em 'Adicionar Pagamento Parcial' ou corrija o valor.");
            return;
          }
        }

        pagamentosFinais.forEach((pag) => {
          let descExtra;
          if (condicaoPagamento === 'sinal_entrega') {
            descExtra = ' (Sinal)';
          } else if (pagamentosFinais.length > 1) {
            descExtra = ` (Parte em ${pag.forma})`;
          } else {
            descExtra = ' - À Vista';
          }

          novasTransacoes.push({
            ...baseTransacao,
            forma_pagamento: pag.forma,
            descricao: `${baseTransacao.descricao}${descExtra}`,
            valor: round2(pag.valor),
            data_vencimento: hoje,
            data_pagamento: hoje,
            status: 'Pago'
          });
        });

        // Grava a dívida (O restante) se for 50% de sinal
        if (condicaoPagamento === 'sinal_entrega' && valorRestanteSinal > 0) {
          const dataFutura = new Date();
          dataFutura.setDate(dataFutura.getDate() + 15);
          const vencimentoRestante = dataLocalISO(dataFutura);

          novasTransacoes.push({
            ...baseTransacao,
            forma_pagamento: 'A Definir',
            descricao: `${baseTransacao.descricao} (Restante a Pagar)`,
            valor: valorRestanteSinal,
            data_vencimento: vencimentoRestante,
            status: 'Pendente'
          });
        }
      }

      const { data: transacoesSalvas, error } = await supabase
        .from('transacoes')
        .insert(novasTransacoes)
        .select('id');

      if (error) {
        console.error('Erro ao salvar no banco:', error);
        toast.error(`Erro no banco de dados: ${error.message}`);
        return;
      }

      if (onSuccess) {
        await onSuccess(transacoesSalvas || []);
      }
      onClose();
    } catch (err) {
      console.error('Erro ao concluir faturamento:', err);
      toast.error(`Erro ao concluir faturamento: ${err.message}`);
    } finally {
      faturandoRef.current = false;
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const precisaInformarValor = valorTotalNum <= 0 && !dadosIniciais?.permitirValorZero;

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm z-[10010] flex items-center justify-center p-4" onClick={isProcessing ? undefined : onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col lg:flex-row overflow-hidden animate-fade-in" onClick={(e) => e.stopPropagation()}>

        {/* LADO ESQUERDO: INFORMAÇÕES BASE */}
        <div className="w-full lg:w-5/12 bg-slate-50 p-6 lg:p-8 flex flex-col justify-between border-r border-slate-200">
          <div>
            <div className="flex justify-between items-center mb-6">
              <h3 className={`text-xl font-bold ${isReceita ? 'text-[#0F4C81]' : 'text-[#E74C3C]'}`}>
                {isReceita ? 'Faturamento' : 'Lançar Despesa'}
              </h3>
            </div>

            {!bloquearTipo && (
              <div className="flex bg-slate-200 p-1 rounded-lg mb-6">
                <button type="button" onClick={() => setTipoTransacao('receita')} className={`flex-1 py-1.5 text-sm font-bold rounded-md transition-all ${isReceita ? 'bg-white text-[#1B9C85] shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Entrada</button>
                <button type="button" onClick={() => setTipoTransacao('despesa')} className={`flex-1 py-1.5 text-sm font-bold rounded-md transition-all ${!isReceita ? 'bg-white text-[#E74C3C] shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Saída</button>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">{isReceita ? 'Cliente / Origem' : 'Fornecedor / Destino'}</label>
                <input type="text" value={entidade} onChange={(e) => setEntidade(e.target.value)} placeholder="Nome..." className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] bg-white text-sm font-medium text-slate-800" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Categoria</label>
                  <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] bg-white text-sm text-slate-700">
                    {categoriasAtuais.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">C. de Custo</label>
                  <select value={centroCusto} onChange={(e) => setCentroCusto(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none focus:border-[#0F4C81] bg-white text-sm text-slate-700">
                    {centrosCustoList.map((centro) => <option key={centro} value={centro}>{centro}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Valor Total (R$)</label>
                <input type="text" inputMode="decimal" value={valorTotalStr} onChange={(e) => handleAlterarValorTotal(e.target.value)} placeholder="0,00" className="w-full border border-slate-300 rounded-lg p-2.5 focus:outline-none text-lg font-bold bg-white text-slate-800" />
              </div>

              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Condição Acordada</label>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => handleMudarCondicao('avista')} className={`p-2 border-2 rounded-lg text-xs font-bold transition-all ${condicaoPagamento === 'avista' ? (isReceita ? 'border-[#1B9C85] bg-[#1B9C85]/10 text-[#1B9C85]' : 'border-[#E74C3C] bg-[#E74C3C]/10 text-[#E74C3C]') : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>À Vista</button>
                  <button type="button" onClick={() => handleMudarCondicao('sinal_entrega')} className={`p-2 border-2 rounded-lg text-xs font-bold transition-all ${condicaoPagamento === 'sinal_entrega' ? 'border-[#0F4C81] bg-[#0F4C81]/10 text-[#0F4C81]' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>Sinal 50%</button>
                  <button type="button" onClick={() => handleMudarCondicao('pendente')} className={`p-2 border-2 rounded-lg text-xs font-bold transition-all ${condicaoPagamento === 'pendente' ? 'border-amber-500 bg-amber-500/10 text-amber-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>A Prazo</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* LADO DIREITO: O CARRINHO DE PAGAMENTOS */}
        <div className="w-full lg:w-7/12 bg-slate-800 text-white p-6 lg:p-8 flex flex-col relative">
          <button type="button" onClick={onClose} disabled={isProcessing} className="absolute top-6 right-6 text-slate-400 hover:text-white transition-colors disabled:opacity-40"><CloseIcon /></button>

          <div className="mb-6">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
              {condicaoPagamento === 'pendente' ? 'Valor a Faturar (Pendente)' : 'Total a Receber Neste Momento'}
            </h4>
            <p className="text-4xl font-black text-[#1B9C85]">
              {formatMoeda(condicaoPagamento === 'pendente' ? valorTotalNum : valorEsperadoGeral)}
            </p>
            {condicaoPagamento === 'sinal_entrega' && (
              <p className="text-xs text-amber-400 mt-1 font-medium">
                A outra metade ({formatMoeda(valorRestanteSinal)}) será gerada como dívida pendente (Restante a Pagar).
              </p>
            )}
            {condicaoPagamento === 'pendente' && (
              <p className="text-xs text-amber-400 mt-1 font-medium">
                Será gerado um título pendente com vencimento em 15 dias.
              </p>
            )}
          </div>

          {/* LISTA MULTI-PAGAMENTOS */}
          {pagamentosAdicionados.length > 0 && (
            <div className="mb-6 bg-slate-700/50 p-4 rounded-xl border border-slate-600 animate-fade-in">
              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Pagamentos Inseridos</h5>
              <div className="space-y-2">
                {pagamentosAdicionados.map((pag, index) => (
                  <div key={index} className="flex justify-between items-center bg-slate-800 p-2.5 rounded-lg border border-slate-700">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-300 text-sm font-semibold">{pag.forma}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-white">{formatMoeda(pag.valor)}</span>
                      <button type="button" onClick={() => removerPagamento(index)} className="text-red-400 hover:text-red-300" title="Remover"><CloseIcon /></button>
                    </div>
                  </div>
                ))}
              </div>
              {valorRestante > 0 && (
                <div className="flex justify-between items-center mt-4 pt-3 border-t border-slate-600">
                  <span className="text-sm font-bold text-amber-400">Falta Receber:</span>
                  <span className="text-xl font-black text-amber-400">{formatMoeda(valorRestante)}</span>
                </div>
              )}
            </div>
          )}

          {/* ÁREA DE INPUT */}
          {precisaInformarValor ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center animate-fade-in">
              <p className="text-slate-400 text-sm">Informe um <strong>Valor Total</strong> maior que zero ao lado para escolher a forma de pagamento.</p>
            </div>
          ) : condicaoPagamento === 'pendente' ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center animate-fade-in">
              <p className="text-slate-300 text-sm mb-6">O lançamento será registrado como <strong>Pendente</strong> no Contas a Receber/Pagar.</p>
              <button type="button" onClick={handleFaturar} disabled={isProcessing} className="w-full py-4 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-lg shadow-lg transition-transform active:scale-95 disabled:opacity-70">
                {isProcessing ? 'Processando...' : 'Gerar Lançamento Pendente'}
              </button>
            </div>
          ) : valorRestante > 0 ? (
            <div className="space-y-4 flex-1 animate-fade-in">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Selecione o Método</h4>
              <div className="grid grid-cols-4 gap-2 mb-4">
                <button type="button" onClick={() => handleMudarFormaPagamento('PIX')} className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border-2 transition-all ${formaPagamento === 'PIX' ? 'border-[#1B9C85] bg-[#1B9C85]/20 text-white shadow-inner' : 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-500'}`}><PixIcon /><span className="text-[10px] font-bold">PIX</span></button>
                <button type="button" onClick={() => handleMudarFormaPagamento('Cartão')} className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border-2 transition-all ${formaPagamento === 'Cartão' ? 'border-[#3498db] bg-[#3498db]/20 text-white shadow-inner' : 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-500'}`}><CardIcon /><span className="text-[10px] font-bold">Cartão</span></button>
                <button type="button" onClick={() => handleMudarFormaPagamento('Dinheiro')} className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border-2 transition-all ${formaPagamento === 'Dinheiro' ? 'border-emerald-500 bg-emerald-500/20 text-white shadow-inner' : 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-500'}`}><CashIcon /><span className="text-[10px] font-bold">Dinheiro</span></button>
                <button type="button" onClick={() => handleMudarFormaPagamento('Cheque')} className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border-2 transition-all ${formaPagamento === 'Cheque' ? 'border-purple-500 bg-purple-500/20 text-white shadow-inner' : 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-500'}`}><CheckIcon /><span className="text-[10px] font-bold">Cheque</span></button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Valor Entregue pelo Cliente (R$)</label>
                <input type="text" inputMode="decimal" value={valorRecebidoStr} onChange={(e) => setValorRecebidoStr(e.target.value)} className="w-full text-2xl font-bold px-4 py-3 bg-slate-900 border-2 border-slate-700 rounded-xl focus:outline-none focus:border-[#1B9C85] text-white" />
              </div>

              {calcularTroco && troco > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/30 p-4 rounded-xl flex justify-between items-center animate-fade-in">
                  <span className="text-amber-400 font-bold">Troco a devolver:</span>
                  <span className="text-xl font-black text-amber-500">{formatMoeda(troco)}</span>
                </div>
              )}

              {faltaInput > 0 ? (
                <button type="button" onClick={adicionarPagamentoParcial} disabled={valorInputNum <= 0} className="mt-4 w-full py-3.5 bg-slate-600 hover:bg-slate-500 text-white rounded-xl font-bold shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50">
                  Adicionar Pagamento Parcial de {formatMoeda(valorInputNum)}
                </button>
              ) : (
                <button type="button" onClick={handleFaturar} disabled={isProcessing} className={`mt-4 w-full py-4 rounded-xl font-bold text-lg shadow-lg transition-transform active:scale-95 disabled:opacity-70 flex items-center justify-center gap-2 ${isReceita ? 'bg-[#1B9C85] hover:bg-[#15806c] text-white' : 'bg-[#E74C3C] hover:bg-[#c0392b] text-white'}`}>
                  {isProcessing ? 'Processando...' : <><CheckIcon /> {isReceita ? 'Confirmar e Finalizar' : 'Registrar Despesa'}</>}
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center items-center text-center animate-fade-in">
              <div className="w-16 h-16 bg-green-500/20 text-green-400 rounded-full flex items-center justify-center mb-4"><CheckIcon /></div>
              <h3 className="text-xl font-bold text-white mb-2">Pagamento Completo!</h3>
              <p className="text-slate-400 mb-6">Aguardando confirmação para salvar no sistema.</p>
              <button type="button" onClick={handleFaturar} disabled={isProcessing} className="w-full py-4 bg-[#1B9C85] hover:bg-[#15806c] text-white rounded-xl font-bold text-lg shadow-lg transition-transform active:scale-95 disabled:opacity-70">
                {isProcessing ? 'Processando...' : 'Concluir Lançamento no Banco'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}