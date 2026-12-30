import React from 'react';
import { dataLocalISO } from '@/services/exportUtils';

const formatarDataOffset = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return dataLocalISO(d);
};

const inicioDoMes = (offsetMes = 0) => {
  const d = new Date();
  const alvo = new Date(d.getFullYear(), d.getMonth() + offsetMes, 1);
  return dataLocalISO(alvo);
};

const fimDoMes = (offsetMes = 0) => {
  const d = new Date();
  const alvo = new Date(d.getFullYear(), d.getMonth() + offsetMes + 1, 0);
  return dataLocalISO(alvo);
};

export default function FiltroPeriodo({
  dataInicio,
  dataFim,
  onChange,
  compact = false,
}) {
  const hoje = dataLocalISO();

  const presets = [
    { id: 'todos', label: 'Todo período', inicio: '', fim: '' },
    { id: 'hoje', label: 'Hoje', inicio: hoje, fim: hoje },
    { id: '7d', label: '7 dias', inicio: formatarDataOffset(-6), fim: hoje },
    { id: 'mes', label: 'Este mês', inicio: inicioDoMes(0), fim: fimDoMes(0) },
    { id: 'mes_ant', label: 'Mês anterior', inicio: inicioDoMes(-1), fim: fimDoMes(-1) },
  ];

  const presetAtivo = presets.find(
    (p) => p.inicio === (dataInicio || '') && p.fim === (dataFim || '')
  )?.id;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'w-full'}`}>
      <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange({ inicio: p.inicio, fim: p.fim })}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
              presetAtivo === p.id
                ? 'bg-white text-[#0F4C81] shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1.5 text-xs">
        <input
          type="date"
          aria-label="Data inicial"
          value={dataInicio || ''}
          onChange={(e) => onChange({ inicio: e.target.value, fim: dataFim || '' })}
          className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 bg-white focus:outline-none focus:border-[#0F4C81]"
        />
        <span className="text-slate-400 font-medium">até</span>
        <input
          type="date"
          aria-label="Data final"
          value={dataFim || ''}
          onChange={(e) => onChange({ inicio: dataInicio || '', fim: e.target.value })}
          className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 bg-white focus:outline-none focus:border-[#0F4C81]"
        />
        {(dataInicio || dataFim) && (
          <button
            type="button"
            onClick={() => onChange({ inicio: '', fim: '' })}
            title="Limpar período"
            aria-label="Limpar período"
            className="px-2 py-1.5 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          >
            Limpar
          </button>
        )}
      </div>
    </div>
  );
}
