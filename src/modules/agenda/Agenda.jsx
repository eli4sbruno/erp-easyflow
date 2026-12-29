import React, { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/supabaseClient";
import { toast } from "@/services/feedback";

const formatarDataLocalISO = (data) => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const normalizarDataISO = (raw) => {
  if (!raw) return '';
  const str = String(raw).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : '';
};

// --- Ícones ---
const ChevronLeft = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>;
const ChevronRight = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>;
const PlusIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>;
const CloseIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>;
const CalendarIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>;

export default function Agenda() {
  const dataAtual = new Date();
  const [currentMonth, setCurrentMonth] = useState(dataAtual.getMonth());
  const [currentYear, setCurrentYear] = useState(dataAtual.getFullYear());
  
  const [eventos, setEventos] = useState([]);
  const [eventosProximos, setEventosProximos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const reqIdRef = useRef(0);

  // Estados do Modal de Novo Evento
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState('');
  const [novaData, setNovaData] = useState('');
  const [novaHora, setNovaHora] = useState('');
  const [novoTipo, setNovoTipo] = useState('Reunião');
  const [novaDescricao, setNovaDescricao] = useState('');

  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const mapearEventos = (ordensData, eventosData) => {
    const listaUnificada = [];

    if (ordensData) {
      for (const os of ordensData) {
        const st = String(os.status || '').trim().toLowerCase();
        if (st === 'cancelada') continue;
        const dataIso = normalizarDataISO(os.data_conclusao);
        if (!dataIso) continue;
        const finalizada = st === 'concluída' || st === 'concluida' || st === 'entregue';
        listaUnificada.push({
          id: `os-${os.id}`,
          origem: 'OS',
          titulo: `Entrega: ${os.solicitante_nome || 'O.S'}`,
          data: dataIso,
          status: os.status,
          cor: finalizada
            ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
            : 'bg-orange-100 text-orange-700 border-orange-200',
        });
      }
    }

    if (eventosData) {
      for (const ev of eventosData) {
        const dataIso = normalizarDataISO(ev.data_evento);
        if (!dataIso) continue;
        listaUnificada.push({
          id: `ev-${ev.id}`,
          origem: 'Evento',
          titulo: ev.titulo,
          data: dataIso,
          hora: ev.hora_evento,
          tipo: ev.tipo,
          descricao: ev.descricao,
          cor: ev.tipo === 'Reunião'
            ? 'bg-purple-100 text-purple-700 border-purple-200'
            : 'bg-slate-100 text-slate-700 border-slate-200',
        });
      }
    }

    return listaUnificada;
  };

  const fetchDadosAgenda = useCallback(async () => {
    const reqId = ++reqIdRef.current;
    setIsLoading(true);
    try {
      const primeiroDia = formatarDataLocalISO(new Date(currentYear, currentMonth, 1));
      const ultimoDia = formatarDataLocalISO(new Date(currentYear, currentMonth + 1, 0));

      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const limite7Dias = new Date(hoje);
      limite7Dias.setDate(hoje.getDate() + 7);
      const hojeIso = formatarDataLocalISO(hoje);
      const limite7Iso = formatarDataLocalISO(limite7Dias);

      const [
        { data: ordensData, error: erroOrdens },
        { data: eventosData, error: erroEventos },
        { data: ordensProx, error: erroOrdensProx },
        { data: eventosProx, error: erroEventosProx },
      ] = await Promise.all([
        supabase
          .from('producao')
          .select('id, solicitante_nome, data_conclusao, status')
          .gte('data_conclusao', primeiroDia)
          .lte('data_conclusao', ultimoDia),
        supabase
          .from('agenda_eventos')
          .select('*')
          .gte('data_evento', primeiroDia)
          .lte('data_evento', ultimoDia),
        supabase
          .from('producao')
          .select('id, solicitante_nome, data_conclusao, status')
          .gte('data_conclusao', hojeIso)
          .lte('data_conclusao', limite7Iso),
        supabase
          .from('agenda_eventos')
          .select('*')
          .gte('data_evento', hojeIso)
          .lte('data_evento', limite7Iso),
      ]);

      if (reqId !== reqIdRef.current) return;

      if (erroOrdens) console.error('Erro ao buscar O.S da agenda:', erroOrdens);
      if (erroEventos) console.error('Erro ao buscar eventos da agenda:', erroEventos);
      if (erroOrdensProx) console.error('Erro ao buscar O.S próximas:', erroOrdensProx);
      if (erroEventosProx) console.error('Erro ao buscar eventos próximos:', erroEventosProx);

      setEventos(mapearEventos(ordensData, eventosData));
      setEventosProximos(
        mapearEventos(ordensProx, eventosProx)
          .sort((a, b) => a.data.localeCompare(b.data))
          .slice(0, 5)
      );
    } catch (err) {
      if (reqId !== reqIdRef.current) return;
      console.error('Erro ao carregar agenda:', err);
    } finally {
      if (reqId === reqIdRef.current) setIsLoading(false);
    }
  }, [currentMonth, currentYear]);

  useEffect(() => {
    fetchDadosAgenda();
  }, [fetchDadosAgenda]);

  // --- NAVEGAÇÃO DO CALENDÁRIO ---
  const nextMonth = () => {
    if (currentMonth === 11) { setCurrentMonth(0); setCurrentYear(currentYear + 1); } 
    else { setCurrentMonth(currentMonth + 1); }
  };

  const prevMonth = () => {
    if (currentMonth === 0) { setCurrentMonth(11); setCurrentYear(currentYear - 1); } 
    else { setCurrentMonth(currentMonth - 1); }
  };

  const irParaHoje = () => {
    setCurrentMonth(dataAtual.getMonth());
    setCurrentYear(dataAtual.getFullYear());
  };

  // --- LÓGICA DE MONTAGEM DOS DIAS ---
  const diasNoMes = new Date(currentYear, currentMonth + 1, 0).getDate();
  const primeiroDiaDoMes = new Date(currentYear, currentMonth, 1).getDay(); // 0 a 6
  
  const diasGrid = [];
  // Adiciona os espaços vazios antes do dia 1
  for (let i = 0; i < primeiroDiaDoMes; i++) { diasGrid.push(null); }
  // Adiciona os dias do mês
  for (let i = 1; i <= diasNoMes; i++) { diasGrid.push(i); }

  // --- NOVO EVENTO MANUAL ---
  const salvarEvento = async () => {
    if (isSaving) return;
    if (!novoTitulo.trim() || !novaData) { toast.warning("Título e data são obrigatórios."); return; }

    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("Sessão expirada. Faça login novamente.");
        return;
      }

      const novo = {
        user_id: user.id,
        titulo: novoTitulo.trim(),
        data_evento: novaData,
        hora_evento: novaHora || null,
        tipo: novoTipo,
        descricao: novaDescricao.trim()
      };

      const { error } = await supabase.from('agenda_eventos').insert([novo]);

      if (error) {
        toast.error(`Erro ao salvar o evento: ${error.message}`);
      } else {
        setIsModalOpen(false);
        setNovoTitulo('');
        setNovaData('');
        setNovaHora('');
        setNovoTipo('Reunião');
        setNovaDescricao('');
        fetchDadosAgenda();
      }
    } catch (err) {
      toast.error(`Erro inesperado ao salvar evento: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in relative z-0 h-full flex flex-col pb-6">
      
      {/* HEADER DA AGENDA */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h2 className="text-2xl font-bold text-[#0F4C81]">Agenda e Entregas</h2>
          <p className="text-sm text-slate-500">Acompanhe prazos de produção, reuniões e lembretes.</p>
        </div>
        
        <div className="flex gap-3">
          <button 
            onClick={irParaHoje}
            className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg text-sm font-bold shadow-sm hover:bg-slate-50 transition-colors"
          >
            Ir para Hoje
          </button>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 bg-[#0F4C81] hover:bg-[#0a3863] text-white rounded-lg text-sm font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-2"
          >
            <PlusIcon /> Novo Evento
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        
        {/* O CALENDÁRIO (ESQUERDA) */}
        <div className="flex-1 bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          
          {/* Controles de Mês */}
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-black text-slate-800 uppercase tracking-wide">
              {meses[currentMonth]} <span className="font-medium text-[#1B9C85]">{currentYear}</span>
            </h3>
            <div className="flex gap-2">
              <button onClick={prevMonth} className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"><ChevronLeft /></button>
              <button onClick={nextMonth} className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"><ChevronRight /></button>
            </div>
          </div>

          {/* Grid Semanal (Cabeçalho) */}
          <div className="grid grid-cols-7 gap-px bg-slate-200 border border-slate-200 rounded-t-lg overflow-hidden">
            {diasSemana.map(dia => (
              <div key={dia} className="bg-slate-50 py-2 text-center text-xs font-bold text-slate-500 uppercase tracking-wider">
                {dia}
              </div>
            ))}
          </div>

          {/* Grid dos Dias */}
          <div className="grid grid-cols-7 gap-px bg-slate-200 border-x border-b border-slate-200 rounded-b-lg">
            {diasGrid.map((dia, index) => {
              if (dia === null) {
                return <div key={`empty-${index}`} className="bg-white min-h-[120px] p-2 opacity-50"></div>;
              }

              // Formata a data atual do loop para "YYYY-MM-DD"
              const dataString = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
              
              // Verifica se é "Hoje" no fuso local
              const hojeFormatado = formatarDataLocalISO(dataAtual);
              const isHoje = dataString === hojeFormatado;

              // Puxa os eventos que caem nesse dia específico
              const eventosDoDia = eventos.filter(ev => ev.data === dataString);

              return (
                <div key={dia} className={`bg-white min-h-[120px] p-2 flex flex-col gap-1 transition-colors hover:bg-slate-50 ${isHoje ? 'bg-blue-50/30' : ''}`}>
                  <div className="flex justify-between items-start mb-1">
                    <span className={`w-7 h-7 flex items-center justify-center rounded-full text-sm font-bold ${isHoje ? 'bg-[#0F4C81] text-white shadow-md' : 'text-slate-700'}`}>
                      {dia}
                    </span>
                  </div>
                  
                  {/* Lista de Eventos no Dia */}
                  <div className="flex flex-col gap-1 overflow-y-auto custom-scrollbar max-h-24">
                    {eventosDoDia.map(ev => (
                      <div key={ev.id} className={`px-2 py-1 rounded text-[10px] font-semibold border leading-tight truncate cursor-pointer ${ev.cor}`} title={`${ev.hora ? ev.hora.substring(0,5) + ' - ' : ''}${ev.titulo}`}>
                        {ev.hora && <span className="opacity-70 mr-1">{ev.hora.substring(0,5)}</span>}
                        {ev.titulo}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* PRÓXIMOS COMPROMISSOS (DIREITA) */}
        <div className="w-full lg:w-80 flex flex-col gap-6 shrink-0">
          <div className="bg-slate-800 rounded-xl p-6 shadow-xl border border-slate-700 text-white">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <CalendarIcon /> Próximos 7 Dias
            </h3>
            
            <div className="space-y-4">
              {isLoading ? (
                <p className="text-sm text-slate-500">Carregando...</p>
              ) : eventosProximos.length === 0 ? (
                <div className="text-sm text-slate-400 border border-dashed border-slate-600 p-4 rounded-lg text-center">
                  Sua agenda está livre nesta semana!
                </div>
              ) : (
                eventosProximos.map(ev => {
                  const [, mes, dia] = ev.data.split('-');
                  const nomeMes = meses[Number(mes) - 1] || '';
                  return (
                    <div key={`sidebar-${ev.id}`} className="bg-slate-700/50 border border-slate-600 p-3 rounded-lg flex gap-3 items-center">
                      <div className="bg-slate-900 rounded-lg p-2 text-center min-w-[50px] border border-slate-700">
                        <div className="text-xs text-slate-400 uppercase font-bold">{nomeMes.substring(0, 3)}</div>
                        <div className="text-xl font-black text-white">{dia}</div>
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <div className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${ev.origem === 'OS' ? 'text-orange-400' : 'text-purple-400'}`}>
                          {ev.tipo || 'Produção'}
                        </div>
                        <div className="text-sm font-semibold truncate" title={ev.titulo}>{ev.titulo}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

      </div>

      {/* MODAL NOVO EVENTO MANUAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[9990] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-fade-in">
            
            <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F4C81]">Agendar Compromisso</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600"><CloseIcon /></button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Título do Evento *</label>
                <input type="text" value={novoTitulo} onChange={(e) => setNovoTitulo(e.target.value)} placeholder="Ex: Reunião Identidade Visual" className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] text-sm font-medium" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data *</label>
                  <input type="date" value={novaData} onChange={(e) => setNovaData(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] text-sm font-medium" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Horário</label>
                  <input type="time" value={novaHora} onChange={(e) => setNovaHora(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] text-sm font-medium" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tipo de Evento</label>
                <select value={novoTipo} onChange={(e) => setNovoTipo(e.target.value)} className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] text-sm font-medium">
                  <option value="Reunião">Reunião</option>
                  <option value="Lembrete">Lembrete / Tarefa</option>
                  <option value="Manutenção">Manutenção de Equipamento</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Detalhes (Opcional)</label>
                <textarea value={novaDescricao} onChange={(e) => setNovaDescricao(e.target.value)} rows="2" placeholder="Link do meet, endereço, pauta..." className="w-full px-4 py-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81] text-sm custom-scrollbar"></textarea>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex gap-3">
              <button type="button" onClick={() => setIsModalOpen(false)} disabled={isSaving} className="flex-1 px-4 py-2.5 text-slate-600 font-bold hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50">Cancelar</button>
              <button type="button" onClick={salvarEvento} disabled={isSaving} className="flex-1 px-4 py-2.5 bg-[#1B9C85] text-white font-bold hover:bg-[#15806c] rounded-lg transition-colors shadow-md active:scale-95 disabled:opacity-60">{isSaving ? 'Salvando...' : 'Salvar na Agenda'}</button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}