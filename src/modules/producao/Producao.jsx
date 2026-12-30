import React, { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/supabaseClient";
import ModalNovaOS from "@/modules/producao/components/ModalNovaOS";
import ImprimirOS from "@/modules/producao/components/ImprimirOS";
import FiltroPeriodo from "@/components/common/FiltroPeriodo";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { toast, confirmarAcao } from "@/services/feedback";
import { buscarTodosRegistros } from "@/services/exportUtils";
import { usePermissoes } from "@/contexts/PermissaoContext";

const isCategoriaServico = (cat) => {
  const norm = String(cat || "").trim().toLowerCase();
  return norm === "serviço" || norm === "servico";
};

const dataLocalISO = () => new Date().toLocaleDateString("en-CA");

// --- Ícones ---
const SearchIcon = () => <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>;
const MenuIcon = () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 12c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"></path></svg>;
const EyeIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>;
const EditIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>;
const TrashIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>;
const ClockIcon = () => <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>;
const KanbanIcon = () => <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M4 5h4v14H4V5zm6 0h4v10h-4V5zm6 0h4v7h-4V5z"></path></svg>;
const ListIcon = () => <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M4 6h2v2H4V6zm0 5h2v2H4v-2zm0 5h2v2H4v-2zm4-10h12v2H8V6zm0 5h12v2H8v-2zm0 5h12v2H8v-2z"></path></svg>;
const PrinterIcon = () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"></path></svg>;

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

export default function Producao() {
  const { pode } = usePermissoes();
  const podeEditarOS = pode('producao.editar');
  const podeCancelarOS = pode('producao.cancelar');

  const [ordens, setOrdens] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [mostrarCanceladasKanban, setMostrarCanceladasKanban] = useState(false);

  const [viewMode, setViewMode] = useState('kanban');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [osSelecionada, setOsSelecionada] = useState(null);
  const [menuAbertoId, setMenuAbertoId] = useState(null);
  const [osParaImprimir, setOsParaImprimir] = useState(null);
  const syncTimeoutRef = useRef(null);

  const statusList = ['Pendente', 'Em Andamento', 'Concluída', 'Entregue', 'Cancelada'];
  const colunasKanbanAtivas = mostrarCanceladasKanban
    ? statusList
    : ['Pendente', 'Em Andamento', 'Concluída', 'Entregue'];

  const fetchOrdens = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setIsLoading(true);
    const { data, error } = await buscarTodosRegistros(() =>
      supabase
        .from('producao')
        .select('*')
        .order('created_at', { ascending: false })
    );

    if (error) {
      console.error('Erro ao buscar ordens de serviço:', error);
    } else {
      setOrdens(data || []);
    }
    if (!silencioso) setIsLoading(false);
  }, []);

  const agendarSincronizacao = useCallback(() => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      fetchOrdens({ silencioso: true });
    }, 250);
  }, [fetchOrdens]);

  useEffect(() => {
    fetchOrdens();
  }, [fetchOrdens]);

  useEffect(() => {
    const channel = supabase
      .channel('producao-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'producao' }, agendarSincronizacao)
      .subscribe();

    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      supabase.removeChannel(channel);
    };
  }, [agendarSincronizacao]);

  useEffect(() => {
    const handleClickFora = () => setMenuAbertoId(null);
    window.addEventListener('click', handleClickFora);
    return () => window.removeEventListener('click', handleClickFora);
  }, []);

  const abrirNovaOS = () => {
    setOsSelecionada(null);
    setIsModalOpen(true);
  };

  const abrirEdicaoOS = (os) => {
    setOsSelecionada({
      ...os,
      itensCusto: parseMateriais(os.materiais_utilizados),
    });
    setIsModalOpen(true);
  };

  const estornarMateriaisOS = async (os) => {
    const materiais = parseMateriais(os.materiais_utilizados).filter(
      (i) => i.produto_id && Number(i.qtd) > 0
    );
    for (let idx = 0; idx < materiais.length; idx += 1) {
      const item = materiais[idx];
      const itemKey = item.id ?? `${item.produto_id}_${idx}`;
      const { error } = await supabase.rpc('registrar_evento_estoque', {
        p_produto_id: item.produto_id,
        p_delta: Math.abs(Number(item.qtd)),
        p_origem_tipo: 'ESTORNO_PRODUCAO',
        p_origem_id: String(os.id),
        p_deposito_id: null,
        p_idempotency_key: `os:${os.id}:item:${itemKey}:estorno`,
        p_observacao: `Estorno por cancelamento da O.S #${os.id}`,
      });
      if (error && !String(error.message || '').toLowerCase().includes('duplicate')) {
        throw new Error(error.message);
      }
    }
  };

  const rebaixarMateriaisOS = async (os) => {
    const materiais = parseMateriais(os.materiais_utilizados).filter(
      (i) => i.produto_id && Number(i.qtd) > 0
    );
    const stamp = Date.now();
    for (let idx = 0; idx < materiais.length; idx += 1) {
      const item = materiais[idx];
      const itemKey = item.id ?? `${item.produto_id}_${idx}`;
      const { error } = await supabase.rpc('registrar_evento_estoque', {
        p_produto_id: item.produto_id,
        p_delta: -Math.abs(Number(item.qtd)),
        p_origem_tipo: 'PRODUCAO',
        p_origem_id: String(os.id),
        p_deposito_id: null,
        p_idempotency_key: `os:${os.id}:item:${itemKey}:consumo:reopen:${stamp}`,
        p_observacao: `Consumo por reabertura da O.S #${os.id}`,
      });
      if (error && !String(error.message || '').toLowerCase().includes('duplicate')) {
        throw new Error(error.message);
      }
    }
  };

  const sincronizarVendaComoEntregue = async (vendaId) => {
    if (!vendaId) return;

    const { error: erroVenda } = await supabase
      .from('vendas')
      .update({ status: 'Entregue' })
      .eq('id', vendaId);

    if (erroVenda) {
      throw new Error(`Erro ao atualizar venda vinculada: ${erroVenda.message}`);
    }

    const { data: itens, error: erroItens } = await supabase
      .from('itens_venda')
      .select('id, produto_id, quantidade, produtos(categoria)')
      .eq('venda_id', vendaId);

    if (erroItens) {
      throw new Error(`Erro ao consultar itens da venda: ${erroItens.message}`);
    }

    for (const item of itens || []) {
      if (!item.produto_id || Number(item.quantidade || 0) <= 0) continue;
      if (isCategoriaServico(item.produtos?.categoria)) continue;
      const { error: erroLedger } = await supabase.rpc('registrar_evento_estoque', {
        p_produto_id: item.produto_id,
        p_delta: -Math.abs(Number(item.quantidade)),
        p_origem_tipo: 'VENDA',
        p_origem_id: String(vendaId),
        p_deposito_id: null,
        p_idempotency_key: `venda:${vendaId}:item:${item.id}:baixa`,
        p_observacao: `Saída por entrega da O.S vinculada à venda #${vendaId}`,
      });
      if (erroLedger && !String(erroLedger.message || '').toLowerCase().includes('duplicate')) {
        throw new Error(erroLedger.message);
      }
    }
  };

  const apagarOS = async (id) => {
    const osAtual = ordens.find((o) => String(o.id) === String(id));
    if (osAtual && String(osAtual.status || '').trim().toLowerCase() === 'cancelada') {
      return;
    }

    const confirmacao = await confirmarAcao({
      title: 'Cancelar Ordem de Serviço',
      message:
        "Deseja realmente CANCELAR esta Ordem de Serviço?\n\nO status será alterado para 'Cancelada' para manter o histórico e estornar materiais do ledger quando aplicável.",
      confirmText: 'Sim, cancelar O.S.',
      variant: 'danger',
    });
    if (!confirmacao) return;

    const anterior = ordens;
    setOrdens((prev) =>
      prev.map((os) => (String(os.id) === String(id) ? { ...os, status: 'Cancelada' } : os))
    );

    try {
      const { error } = await supabase
        .from('producao')
        .update({ status: 'Cancelada' })
        .eq('id', id);

      if (error) {
        toast.error(`Erro ao cancelar O.S: ${error.message}`);
        setOrdens(anterior);
        return;
      }

      if (osAtual && osAtual.status !== 'Cancelada') {
        await estornarMateriaisOS(osAtual);
      }
      toast.success('Ordem de Serviço cancelada.');
    } catch (err) {
      toast.warning(`O.S cancelada, mas houve erro ao estornar materiais: ${err.message}`);
      fetchOrdens({ silencioso: true });
    }
  };

  const atualizarStatus = async (id, novoStatus) => {
    const anterior = ordens;
    const osAtual = ordens.find((o) => String(o.id) === String(id));

    setOrdens((prev) =>
      prev.map((os) => (String(os.id) === String(id) ? { ...os, status: novoStatus } : os))
    );

    try {
      const { error } = await supabase
        .from('producao')
        .update({ status: novoStatus })
        .eq('id', id);

      if (error) {
        toast.error(`Erro ao atualizar status: ${error.message}`);
        setOrdens(anterior);
        return;
      }

      if (osAtual && osAtual.status !== 'Cancelada' && novoStatus === 'Cancelada') {
        await estornarMateriaisOS(osAtual);
      } else if (osAtual && osAtual.status === 'Cancelada' && novoStatus !== 'Cancelada') {
        await rebaixarMateriaisOS(osAtual);
      }

      if (novoStatus === 'Entregue' && osAtual?.venda_id) {
        await sincronizarVendaComoEntregue(osAtual.venda_id);
      }
    } catch (err) {
      toast.error(`Erro na sincronização: ${err.message}`);
      fetchOrdens({ silencioso: true });
    }
  };

  const toggleMenu = (e, id) => {
    e.stopPropagation();
    setMenuAbertoId(menuAbertoId === id ? null : id);
  };

  const formatData = (dataStr) => {
    if (!dataStr) return '---';
    const limpo = String(dataStr).slice(0, 10);
    const [ano, mes, dia] = limpo.split('-');
    if (ano && mes && dia) return `${dia}/${mes}/${ano}`;
    const dataObj = new Date(dataStr);
    dataObj.setMinutes(dataObj.getMinutes() + dataObj.getTimezoneOffset());
    return dataObj.toLocaleDateString('pt-BR');
  };

  const isPrazoVencido = (os) => {
    if (!os?.data_conclusao) return false;
    if (os.status === 'Concluída' || os.status === 'Entregue' || os.status === 'Cancelada') return false;
    const hojeIso = dataLocalISO();
    return String(os.data_conclusao).slice(0, 10) < hojeIso;
  };

  const shortId = (id) => {
    if (!id) return '';
    const strId = id.toString();
    return strId.length > 8 ? strId.substring(0, 8).toUpperCase() : strId.toUpperCase();
  };

  const onDragEnd = (result) => {
    if (!podeEditarOS) {
      toast.warning('Seu perfil possui apenas visualização de O.S.');
      return;
    }
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    if (destination.droppableId === 'Cancelada' && !podeCancelarOS) {
      toast.warning('Seu perfil não possui permissão para cancelar O.S.');
      return;
    }
    if (destination.droppableId !== source.droppableId) {
      atualizarStatus(draggableId, destination.droppableId);
    }
  };

  const ordensFiltradas = ordens.filter((os) => {
    const dtOs = os.data_abertura
      ? String(os.data_abertura).slice(0, 10)
      : os.created_at
        ? new Date(os.created_at).toLocaleDateString('en-CA')
        : '';
    if (dataInicio && (!dtOs || dtOs < dataInicio)) return false;
    if (dataFim && (!dtOs || dtOs > dataFim)) return false;

    const termo = searchTerm.trim().toLowerCase();
    if (!termo) return true;
    const nomeBusca = (os.solicitante_nome || '').toLowerCase();
    const descBusca = (os.descricao_solicitacao || os.descricao || '').toLowerCase();
    return (
      nomeBusca.includes(termo) ||
      descBusca.includes(termo) ||
      os.id?.toString().toLowerCase().includes(termo)
    );
  });

  const colunasKanban = {
    Pendente: ordensFiltradas.filter((os) => os.status === 'Pendente' || !os.status),
    'Em Andamento': ordensFiltradas.filter((os) => os.status === 'Em Andamento'),
    Concluída: ordensFiltradas.filter((os) => os.status === 'Concluída'),
    Entregue: ordensFiltradas.filter((os) => os.status === 'Entregue'),
    Cancelada: ordensFiltradas.filter((os) => os.status === 'Cancelada'),
  };

  const coresColuna = {
    Pendente: 'border-t-amber-400 bg-amber-50/30',
    'Em Andamento': 'border-t-blue-500 bg-blue-50/30',
    Concluída: 'border-t-emerald-500 bg-emerald-50/30',
    Entregue: 'border-t-teal-600 bg-teal-50/30',
    Cancelada: 'border-t-red-500 bg-red-50/30',
  };

  const coresTag = {
    Pendente: 'bg-amber-100 text-amber-700',
    'Em Andamento': 'bg-blue-100 text-blue-700',
    Concluída: 'bg-emerald-100 text-emerald-700',
    Entregue: 'bg-teal-100 text-teal-800',
    Cancelada: 'bg-red-100 text-red-700',
  };

  return (
    <div className="space-y-6 animate-fade-in relative z-0 h-full flex flex-col pb-6 print:hidden">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <p className="text-sm text-slate-500">
          {viewMode === 'kanban'
            ? 'Arraste os cards para atualizar o status das Ordens de Serviço.'
            : 'Histórico completo e detalhado de todas as produções.'}
        </p>

        {podeEditarOS && (
          <button
            type="button"
            onClick={abrirNovaOS}
            className="px-4 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 flex items-center gap-2 shrink-0"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
            </svg>
            Nova O.S.
          </button>
        )}
      </div>

      <div className="flex flex-col lg:flex-row gap-6 shrink-0">
        <div className="flex-1 grid grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#0F4C81]">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total de O.S</h3>
            <div className="text-2xl font-black text-slate-800">{ordensFiltradas.length}</div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#3498db]">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Em Andamento</h3>
            <div className="text-2xl font-black text-[#3498db]">{colunasKanban['Em Andamento'].length}</div>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 border-l-4 border-l-[#1B9C85]">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Entregues</h3>
            <div className="text-2xl font-black text-[#1B9C85]">{colunasKanban['Entregue'].length}</div>
          </div>
        </div>

        <div className="w-full lg:w-fit flex flex-wrap items-center gap-3 my-auto">
          <div className="flex bg-slate-200/60 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'kanban' ? 'bg-white shadow-sm text-[#0F4C81]' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <KanbanIcon /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('historico')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewMode === 'historico' ? 'bg-white shadow-sm text-[#0F4C81]' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <ListIcon /> Histórico
            </button>
          </div>

          {viewMode === 'kanban' && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white px-3 py-2.5 rounded-xl border border-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mostrarCanceladasKanban}
                onChange={(e) => setMostrarCanceladasKanban(e.target.checked)}
                className="rounded text-[#0F4C81]"
              />
              Canceladas ({colunasKanban.Cancelada.length})
            </label>
          )}

          <div className="w-full lg:w-72 bg-white p-2 rounded-xl shadow-sm border border-slate-100 flex items-center">
            <div className="pl-3 pointer-events-none text-slate-400">
              <SearchIcon />
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar O.S, cliente ou desc..."
              className="w-full px-3 py-2 bg-transparent focus:outline-none text-sm font-medium text-slate-700"
            />
          </div>
        </div>
      </div>

      <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-100 shrink-0">
        <FiltroPeriodo
          dataInicio={dataInicio}
          dataFim={dataFim}
          onChange={({ inicio, fim }) => {
            setDataInicio(inicio);
            setDataFim(fim);
          }}
        />
      </div>

      {viewMode === 'kanban' ? (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex-1 flex gap-6 overflow-x-auto custom-scrollbar pb-4 min-h-[500px]">
            {isLoading ? (
              <div className="w-full flex items-center justify-center text-slate-400 font-medium">
                Carregando quadro de produção...
              </div>
            ) : (
              colunasKanbanAtivas.map((status) => (
                <div
                  key={status}
                  className={`flex flex-col w-80 shrink-0 bg-slate-50/80 border-t-4 rounded-xl shadow-sm transition-colors ${coresColuna[status]}`}
                >
                  <div className="p-4 border-b border-slate-200/50 flex justify-between items-center bg-white/50 rounded-t-lg">
                    <h3 className="font-bold text-slate-700">{status}</h3>
                    <span className="bg-white px-2 py-0.5 rounded-full text-xs font-bold text-slate-500 shadow-sm border border-slate-100">
                      {colunasKanban[status].length}
                    </span>
                  </div>

                  <Droppable droppableId={status}>
                    {(provided, snapshot) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`flex-1 flex flex-col gap-3 p-3 overflow-y-auto custom-scrollbar transition-colors ${snapshot.isDraggingOver ? 'bg-slate-200/50' : ''}`}
                      >
                        {colunasKanban[status].length === 0 && !snapshot.isDraggingOver && (
                          <div className="text-center py-8 text-xs font-medium text-slate-400 border-2 border-dashed border-slate-200 rounded-lg">
                            Solte cards aqui
                          </div>
                        )}

                        {colunasKanban[status].map((os, index) => {
                          const vencida = isPrazoVencido(os);
                          return (
                            <Draggable key={os.id} draggableId={String(os.id)} index={index}>
                              {(provided, snapshot) => (
                                <div
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  {...provided.dragHandleProps}
                                  onDoubleClick={() => abrirEdicaoOS(os)}
                                  className={`bg-white p-4 rounded-xl border group relative ${
                                    snapshot.isDragging
                                      ? 'border-[#0F4C81] shadow-2xl ring-4 ring-[#0F4C81]/10 z-50'
                                      : 'shadow-sm border-slate-200 hover:border-[#0F4C81]/30 transition-colors'
                                  }`}
                                  style={{ ...provided.draggableProps.style }}
                                >
                                  <div className="flex justify-between items-start mb-2">
                                    <div className="flex flex-wrap gap-1.5 items-center">
                                      <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${coresTag[status]}`}>
                                        #{shortId(os.id)}
                                      </span>
                                      {os.tipo_op === 'Interna' && (
                                        <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-[9px] font-bold uppercase tracking-wider">
                                          Interna
                                        </span>
                                      )}
                                      {os.venda_id && (
                                        <span className="px-1.5 py-0.5 bg-sky-100 text-sky-700 rounded text-[9px] font-bold uppercase tracking-wider">
                                          Venda
                                        </span>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      onMouseDown={(e) => e.stopPropagation()}
                                      onClick={(e) => toggleMenu(e, os.id)}
                                      className="text-slate-300 hover:text-[#0F4C81] p-1 rounded transition-colors -mr-2 -mt-2 cursor-pointer"
                                    >
                                      <MenuIcon />
                                    </button>

                                    {menuAbertoId === os.id && (
                                      <div className="absolute right-6 top-8 w-44 bg-white rounded-lg shadow-xl border border-slate-100 py-1 z-[100] animate-fade-in origin-top-right">
                                        <button
                                          type="button"
                                          onMouseDown={(e) => e.stopPropagation()}
                                          onClick={(e) => { e.stopPropagation(); abrirEdicaoOS(os); setMenuAbertoId(null); }}
                                          className="w-full text-left px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-[#0F4C81] flex items-center gap-2"
                                        >
                                          <EyeIcon /> Visualizar / Editar
                                        </button>
                                        <button
                                          type="button"
                                          onMouseDown={(e) => e.stopPropagation()}
                                          onClick={(e) => { e.stopPropagation(); setOsParaImprimir(os); setMenuAbertoId(null); }}
                                          className="w-full text-left px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-[#0F4C81] flex items-center gap-2"
                                        >
                                          <PrinterIcon /> Imprimir O.S
                                        </button>
                                        <div className="h-px bg-slate-100 my-1 mx-2" />
                                        <button
                                          type="button"
                                          onMouseDown={(e) => e.stopPropagation()}
                                          onClick={(e) => { e.stopPropagation(); apagarOS(os.id); setMenuAbertoId(null); }}
                                          className="w-full text-left px-4 py-2 text-xs font-bold text-red-500 hover:bg-red-50 flex items-center gap-2"
                                        >
                                          <TrashIcon /> Cancelar O.S
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="mb-3">
                                    <h4 className="font-bold text-slate-800 text-sm leading-tight mb-1">
                                      {os.solicitante_nome || 'Sem Cliente'}
                                    </h4>
                                    <p
                                      className="text-xs text-slate-500 line-clamp-2 leading-relaxed"
                                      title={os.descricao_solicitacao || os.descricao}
                                    >
                                      {os.descricao_solicitacao || os.descricao || 'Sem descrição detalhada do serviço.'}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100">
                                    <div className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-400">
                                      <span className="flex items-center gap-1">
                                        <ClockIcon /> {formatData(os.data_abertura)}
                                      </span>
                                      {os.data_conclusao && (
                                        <span className={vencida ? 'text-red-600 font-bold' : 'text-slate-500'}>
                                          Entrega: {formatData(os.data_conclusao)}
                                        </span>
                                      )}
                                    </div>
                                    <div
                                      className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center text-[9px] font-bold"
                                      title={`Responsável: ${os.responsavel || 'Equipe'}`}
                                    >
                                      {(os.responsavel || 'Eq').substring(0, 2).toUpperCase()}
                                    </div>
                                  </div>
                                </div>
                              )}
                            </Draggable>
                          );
                        })}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              ))
            )}
          </div>
        </DragDropContext>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex-1 animate-fade-in">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-6 py-4">ID / O.S</th>
                  <th className="px-6 py-4">Cliente / Solicitante</th>
                  <th className="px-6 py-4">Descrição</th>
                  <th className="px-6 py-4">Abertura / Prazo</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr><td colSpan="6" className="px-6 py-12 text-center text-slate-400 font-medium">Carregando histórico...</td></tr>
                ) : ordensFiltradas.length === 0 ? (
                  <tr><td colSpan="6" className="px-6 py-12 text-center text-slate-400 font-medium">Nenhuma Ordem de Serviço encontrada.</td></tr>
                ) : (
                  ordensFiltradas.map((os) => (
                    <tr key={os.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-bold text-[#0F4C81]">#{shortId(os.id)}</div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {os.tipo_op === 'Interna' ? 'Interna' : 'Cliente'}
                          {os.venda_id ? ' · Venda' : ''}
                        </div>
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-800">
                        {os.solicitante_nome || 'Sem Nome'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-xs text-slate-500 truncate max-w-xs" title={os.descricao_solicitacao || os.descricao}>
                          {os.descricao_solicitacao || os.descricao || '---'}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-500 font-medium text-xs">
                        <div>{formatData(os.data_abertura)}</div>
                        {os.data_conclusao && (
                          <div className={isPrazoVencido(os) ? 'text-red-600 font-bold' : 'text-slate-400'}>
                            Prazo: {formatData(os.data_conclusao)}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${coresTag[os.status || 'Pendente']}`}>
                          {os.status || 'Pendente'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => abrirEdicaoOS(os)}
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-[#0F4C81] rounded-lg transition-colors"
                            title="Visualizar / Editar"
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOsParaImprimir(os)}
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-[#0F4C81] rounded-lg transition-colors"
                            title="Imprimir O.S"
                          >
                            <PrinterIcon />
                          </button>
                          <button
                            type="button"
                            onClick={() => apagarOS(os.id)}
                            className="p-2 bg-slate-100 hover:bg-red-100 text-slate-400 hover:text-red-500 rounded-lg transition-colors"
                            title="Cancelar O.S"
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalNovaOS
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => fetchOrdens({ silencioso: true })}
        dadosIniciais={osSelecionada}
      />

      {osParaImprimir && (
        <ImprimirOS os={osParaImprimir} onClose={() => setOsParaImprimir(null)} />
      )}
    </div>
  );
}