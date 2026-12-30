import React, { useState } from 'react';
import { supabase } from '@/supabaseClient';
import { PERMITIR_AUTO_CADASTRO_EMPRESA } from '@/services/permissoes';
import { toast } from '@/services/feedback';

export default function TelaAcessoPendente({
  email,
  statusAcesso,
  onLogout,
  onRecarregar,
}) {
  const [nomeEmpresa, setNomeEmpresa] = useState('');
  const [criando, setCriando] = useState(false);

  const isInativo = statusAcesso === 'inativo';

  const handleCriarEmpresa = async (e) => {
    e.preventDefault();
    if (!nomeEmpresa.trim() || criando) return;

    setCriando(true);
    try {
      const { error } = await supabase.rpc('criar_empresa_inicial', {
        p_nome_empresa: nomeEmpresa.trim(),
      });
      if (error) {
        toast.error(`Não foi possível criar a empresa: ${error.message}`);
        return;
      }
      toast.success('Empresa criada com sucesso! Bem-vindo ao EasyFlow ERP.');
      if (onRecarregar) await onRecarregar();
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setCriando(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F7FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-fade-in">
        <div className="bg-[#0F4C81] p-6 text-center text-white">
          <h1 className="text-2xl font-black tracking-widest">
            EASY<span className="text-[#1B9C85]">FLOW</span>
          </h1>
          <p className="text-xs text-blue-100 mt-1 font-medium">
            {isInativo
              ? 'Conta desativada na empresa'
              : PERMITIR_AUTO_CADASTRO_EMPRESA
                ? 'Configure sua empresa para começar'
                : 'Acesso aguardando convite'}
          </p>
        </div>

        <div className="p-7 space-y-5">
          {isInativo ? (
            <div className="text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 text-[#E74C3C] flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-800">Seu acesso foi desativado</h2>
              <p className="text-sm text-slate-600">
                O e-mail <strong>{email}</strong> está temporariamente inativo. Peça ao administrador da sua empresa para reativar seu acesso.
              </p>
            </div>
          ) : PERMITIR_AUTO_CADASTRO_EMPRESA ? (
            <form onSubmit={handleCriarEmpresa} className="space-y-4">
              <p className="text-sm text-slate-600 text-center">
                Não encontramos um convite pendente para <strong>{email}</strong>. Se você é o responsável por uma nova gráfica, crie sua empresa abaixo:
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">
                  Nome da Empresa *
                </label>
                <input
                  type="text"
                  required
                  value={nomeEmpresa}
                  onChange={(e) => setNomeEmpresa(e.target.value)}
                  placeholder="Ex: Gráfica Rápida Central"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <button
                type="submit"
                disabled={criando}
                className="w-full py-2.5 px-4 bg-[#1B9C85] hover:bg-[#15806c] text-white font-bold rounded-xl shadow-sm transition-colors disabled:opacity-60"
              >
                {criando ? 'Criando empresa...' : 'Criar Minha Empresa'}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-slate-800">Acesso pendente de convite</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                O e-mail <strong>{email}</strong> ainda não foi pré-cadastrado em nenhuma empresa.
              </p>
              <p className="text-xs text-slate-500">
                Peça ao administrador para adicionar seu e-mail em <strong>Configurações → Equipe & Permissões</strong> e clique em &ldquo;Verificar novamente&rdquo;.
              </p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2">
            <button
              type="button"
              onClick={onRecarregar}
              className="w-full py-2.5 px-4 bg-[#0F4C81] hover:bg-[#0a3863] text-white text-sm font-bold rounded-xl transition-colors"
            >
              Verificar novamente
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl transition-colors"
            >
              Sair desta conta
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
