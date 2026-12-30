// Utilitário de exportação CSV compatível com Excel em PT-BR (BOM UTF-8 + separador ";")

export function dataLocalISO(date = new Date()) {
  return date.toLocaleDateString('en-CA');
}

function escaparCelulaCsv(valor) {
  const texto = valor == null ? '' : String(valor);
  return `"${texto.replace(/"/g, '""')}"`;
}

export function exportarParaCsv({ nomeArquivo, cabecalhos, linhas }) {
  if (!Array.isArray(linhas) || linhas.length === 0) return false;

  const corpo = [
    cabecalhos.map(escaparCelulaCsv).join(';'),
    ...linhas.map((linha) => linha.map(escaparCelulaCsv).join(';')),
  ].join('\r\n');

  const blob = new Blob([`\uFEFF${corpo}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo.endsWith('.csv') ? nomeArquivo : `${nomeArquivo}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

// Helper para buscar todas as linhas no Supabase paginando em blocos de 1000 (.range)
export async function buscarTodosRegistros(buildQuery, tamanhoLote = 1000, maxLotes = 10) {
  const acumulado = [];
  for (let lote = 0; lote < maxLotes; lote += 1) {
    const inicio = lote * tamanhoLote;
    const fim = inicio + tamanhoLote - 1;
    const { data, error } = await buildQuery().range(inicio, fim);
    if (error) return { data: null, error };
    if (!data || data.length === 0) break;
    acumulado.push(...data);
    if (data.length < tamanhoLote) break;
  }
  return { data: acumulado, error: null };
}
