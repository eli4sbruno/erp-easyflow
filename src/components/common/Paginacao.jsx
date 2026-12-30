import React from 'react';

export default function Paginacao({
  paginaAtual,
  totalItens,
  itensPorPagina,
  onMudarPagina,
  onMudarItensPorPagina,
}) {
  const totalPaginas = Math.max(1, Math.ceil(totalItens / itensPorPagina));
  const inicio = totalItens === 0 ? 0 : (paginaAtual - 1) * itensPorPagina + 1;
  const fim = Math.min(totalItens, paginaAtual * itensPorPagina);

  if (totalItens === 0) return null;

  return (
    <div className="px-4 sm:px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
      <div className="flex items-center gap-3">
        <span>
          Mostrando <strong className="text-slate-800">{inicio}–{fim}</strong> de{' '}
          <strong className="text-slate-800">{totalItens}</strong> registros
        </span>
        {onMudarItensPorPagina && (
          <select
            aria-label="Registros por página"
            value={itensPorPagina}
            onChange={(e) => {
              onMudarItensPorPagina(Number(e.target.value));
              onMudarPagina(1);
            }}
            className="px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:border-[#0F4C81]"
          >
            <option value={15}>15 / pág</option>
            <option value={25}>25 / pág</option>
            <option value={50}>50 / pág</option>
            <option value={100}>100 / pág</option>
          </select>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={paginaAtual <= 1}
          onClick={() => onMudarPagina(paginaAtual - 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Anterior
        </button>
        <span className="px-2.5 font-semibold text-slate-700">
          Página {paginaAtual} de {totalPaginas}
        </span>
        <button
          type="button"
          disabled={paginaAtual >= totalPaginas}
          onClick={() => onMudarPagina(paginaAtual + 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          Próxima
        </button>
      </div>
    </div>
  );
}
