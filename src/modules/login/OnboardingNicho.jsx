import React, { useState } from 'react';
import { supabase } from '@/supabaseClient';
import { NICHOS, obterNicho } from '@/services/nichos';
import { toast } from '@/services/feedback';

const NICHO_ICONS = {
  grafica: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
    </svg>
  ),
  varejo: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  assistencia: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  sob_medida: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v14a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4z" />
    </svg>
  ),
  personalizados: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
    </svg>
  ),
  automotivo: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1" />
    </svg>
  ),
  servicos: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  outro: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
};

export default function OnboardingNicho({ email, onLogout, onRecarregar }) {
  const [etapa, setEtapa] = useState(1); // 1 = seleção de nicho, 2 = dados da empresa + módulos
  const [segmentoId, setSegmentoId] = useState('');
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [telefone, setTelefone] = useState('');
  const [modulos, setModulos] = useState({
    producao: true,
    estoque: true,
    pdv: true,
    calculadora_m2: false,
  });
  const [criando, setCriando] = useState(false);

  const nichoSelecionado = segmentoId ? obterNicho(segmentoId) : null;

  const selecionarNicho = (nicho) => {
    setSegmentoId(nicho.id);
    setModulos({ ...nicho.modulosPadrao });
  };

  const avancarParaDados = () => {
    if (!segmentoId) {
      toast.warning('Selecione o segmento do seu negócio para continuar.');
      return;
    }
    setEtapa(2);
  };

  const alternarModulo = (chave) => {
    setModulos((prev) => ({ ...prev, [chave]: !prev[chave] }));
  };

  const handleCriarEmpresa = async (e) => {
    e.preventDefault();
    if (!nomeEmpresa.trim() || criando) {
      toast.warning('Informe o nome da sua empresa.');
      return;
    }

    setCriando(true);
    try {
      const { error } = await supabase.rpc('criar_empresa_inicial', {
        p_nome_empresa: nomeEmpresa.trim(),
        p_segmento: segmentoId || 'outro',
        p_config_modulos: modulos,
        p_telefone: telefone.trim() || null,
      });

      if (error) {
        // Fallback se a função de 4 argumentos ainda não foi migrada no banco
        if (String(error.code || '') === 'PGRST202' || String(error.message || '').includes('criar_empresa_inicial')) {
          const { error: erroLegado } = await supabase.rpc('criar_empresa_inicial', {
            p_nome_empresa: nomeEmpresa.trim(),
          });
          if (erroLegado) {
            toast.error(`Não foi possível criar a empresa: ${erroLegado.message}`);
            return;
          }
        } else {
          toast.error(`Não foi possível criar a empresa: ${error.message}`);
          return;
        }
      }

      toast.success('Empresa configurada com sucesso! Bem-vindo ao EasyFlow ERP.');
      if (onRecarregar) await onRecarregar();
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setCriando(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F7FA] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden animate-fade-in">
        {/* Cabeçalho */}
        <div className="bg-[#0F4C81] px-6 sm:px-8 py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-black tracking-widest">
                EASY<span className="text-[#1B9C85]">FLOW</span>
              </h1>
              <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-white/15 text-blue-100">
                Passo {etapa} de 2
              </span>
            </div>
            <p className="text-sm text-blue-100 mt-1 font-medium">
              {etapa === 1
                ? 'Qual tipo de negócio você gerencia? Vamos adaptar o ERP para a sua rotina.'
                : 'Informe os dados da sua empresa e ajuste os módulos que deseja ativar.'}
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-blue-200 hidden md:inline">{email}</span>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors"
            >
              Sair
            </button>
          </div>
        </div>

        {/* Barra de Progresso */}
        <div className="h-1.5 bg-slate-100 w-full">
          <div
            className="h-full bg-[#1B9C85] transition-all duration-300"
            style={{ width: etapa === 1 ? '50%' : '100%' }}
          />
        </div>

        {/* Conteúdo */}
        <div className="p-6 sm:p-8">
          {etapa === 1 ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {NICHOS.map((nicho) => {
                  const selecionado = segmentoId === nicho.id;
                  return (
                    <button
                      key={nicho.id}
                      type="button"
                      onClick={() => selecionarNicho(nicho)}
                      className={`text-left p-4 rounded-2xl border-2 transition-all flex flex-col justify-between gap-3 hover:shadow-md ${
                        selecionado
                          ? 'border-[#0F4C81] bg-blue-50/40 ring-2 ring-[#0F4C81]/15 shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div
                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                              selecionado
                                ? 'bg-[#0F4C81] text-white'
                                : 'bg-slate-100 text-[#0F4C81]'
                            }`}
                          >
                            {NICHO_ICONS[nicho.id] || NICHO_ICONS.outro}
                          </div>
                          {selecionado && (
                            <span className="w-6 h-6 rounded-full bg-[#1B9C85] text-white flex items-center justify-center">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          )}
                        </div>

                        <div>
                          <h2 className="text-sm font-bold text-slate-800 leading-snug">
                            {nicho.nome}
                          </h2>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            {nicho.exemplos}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-100">
                        {nicho.destaques.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <p className="text-xs text-slate-500">
                  Você poderá trocar o segmento ou ativar/desativar módulos a qualquer momento em <strong>Configurações</strong>.
                </p>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={onRecarregar}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                  >
                    Fui convidado por uma equipe
                  </button>
                  <button
                    type="button"
                    disabled={!segmentoId}
                    onClick={avancarParaDados}
                    className="px-6 py-2.5 rounded-xl bg-[#0F4C81] hover:bg-[#0a3863] text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Continuar →
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCriarEmpresa} className="max-w-2xl mx-auto space-y-6">
              {nichoSelecionado && (
                <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#0F4C81] text-white flex items-center justify-center shrink-0">
                      {NICHO_ICONS[nichoSelecionado.id] || NICHO_ICONS.outro}
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C81]">
                        Segmento selecionado
                      </p>
                      <p className="text-sm font-bold text-slate-800">{nichoSelecionado.nome}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEtapa(1)}
                    className="text-xs font-bold text-[#0F4C81] hover:underline"
                  >
                    Trocar negócio
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">
                    Nome do seu Negócio *
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={nomeEmpresa}
                    onChange={(e) => setNomeEmpresa(e.target.value)}
                    placeholder="Ex: Studio Criativo / Loja Central"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">
                    WhatsApp / Telefone (Opcional)
                  </label>
                  <input
                    type="text"
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    placeholder="(00) 99999-9999"
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Módulos sugeridos para o seu segmento
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Dashboard, Vendas/Orçamentos, Clientes e Financeiro já vêm ativos. Personalize os opcionais abaixo:
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      chave: 'producao',
                      titulo: nichoSelecionado?.rotulos?.moduloProducao || 'Produção / O.S.',
                      desc: 'Quadro Kanban, prazos e impressão de O.S.',
                    },
                    {
                      chave: 'estoque',
                      titulo: 'Controle de Estoque',
                      desc: 'Produtos, insumos, ledger, reposição e gráficos.',
                    },
                    {
                      chave: 'pdv',
                      titulo: 'Caixa Rápido (PDV / F12)',
                      desc: 'Frente de caixa ágil para balcão com cupom.',
                    },
                    {
                      chave: 'calculadora_m2',
                      titulo: 'Calculadora por m² (L × A)',
                      desc: 'Cálculo automático de área em pedidos sob medida.',
                    },
                  ].map((item) => (
                    <label
                      key={item.chave}
                      className={`p-3.5 rounded-xl border cursor-pointer flex items-start gap-3 transition-colors ${
                        modulos[item.chave]
                          ? 'border-[#1B9C85] bg-emerald-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(modulos[item.chave])}
                        onChange={() => alternarModulo(item.chave)}
                        className="mt-0.5 w-4 h-4 rounded text-[#1B9C85]"
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-800">{item.titulo}</p>
                        <p className="text-xs text-slate-500">{item.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setEtapa(1)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  ← Voltar
                </button>
                <button
                  type="submit"
                  disabled={criando}
                  className="px-6 py-2.5 rounded-xl bg-[#1B9C85] hover:bg-[#15806c] text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-60"
                >
                  {criando ? 'Preparando seu ERP...' : 'Começar a usar o EasyFlow'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
