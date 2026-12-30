import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/supabaseClient';
import Modal from '@/components/modals/Modal';
import { usePermissoes } from '@/contexts/PermissaoContext';
import {
  PAPEIS,
  CATALOGO_PERMISSOES,
  PERMISSOES_POR_PAPEL,
  obterInfoPapel,
} from '@/services/permissoes';
import { toast, confirmarAcao } from '@/services/feedback';

export default function EquipeTab() {
  const { empresa, membro: membroAtual, migracaoPendente, recarregarAcesso } = usePermissoes();

  const [membros, setMembros] = useState([]);
  const [convites, setConvites] = useState([]);
  const [carregando, setCarregando] = useState(true);

  // Formulário de convite / pré-cadastro
  const [novoNome, setNovoNome] = useState('');
  const [novoEmail, setNovoEmail] = useState('');
  const [novoPapel, setNovoPapel] = useState('vendedor');
  const [enviando, setEnviando] = useState(false);

  // Modal de ajuste fino de permissões
  const [membroEditandoPerms, setMembroEditandoPerms] = useState(null);
  const [extrasTemp, setExtrasTemp] = useState({});
  const [salvandoPerms, setSalvandoPerms] = useState(false);

  const gruposPermissoes = useMemo(() => {
    const mapa = new Map();
    for (const item of CATALOGO_PERMISSOES) {
      if (!mapa.has(item.grupo)) mapa.set(item.grupo, []);
      mapa.get(item.grupo).push(item);
    }
    return Array.from(mapa.entries());
  }, []);

  const carregarEquipe = useCallback(async () => {
    if (migracaoPendente || !empresa?.id) {
      setCarregando(false);
      return;
    }

    setCarregando(true);
    try {
      const [resMembros, resConvites] = await Promise.all([
        supabase
          .from('empresa_membros')
          .select('*')
          .eq('empresa_id', empresa.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('empresa_convites')
          .select('*')
          .eq('empresa_id', empresa.id)
          .eq('status', 'pendente')
          .order('created_at', { ascending: false }),
      ]);

      if (resMembros.error) {
        toast.error(`Erro ao carregar membros: ${resMembros.error.message}`);
      } else {
        setMembros(resMembros.data || []);
      }

      if (resConvites.error) {
        toast.error(`Erro ao carregar convites: ${resConvites.error.message}`);
      } else {
        setConvites(resConvites.data || []);
      }
    } catch (err) {
      toast.error(`Erro inesperado ao carregar equipe: ${err.message}`);
    } finally {
      setCarregando(false);
    }
  }, [empresa?.id, migracaoPendente]);

  useEffect(() => {
    carregarEquipe();
  }, [carregarEquipe]);

  const totalAdminsAtivos = useMemo(
    () => membros.filter((m) => m.ativo && m.papel === 'admin').length,
    [membros]
  );

  const handleConvidar = async (e) => {
    e.preventDefault();
    if (enviando) return;
    const emailLimpo = novoEmail.trim().toLowerCase();
    if (!emailLimpo || !emailLimpo.includes('@')) {
      toast.warning('Informe um e-mail válido para o funcionário.');
      return;
    }

    const jaMembro = membros.some((m) => String(m.email || '').toLowerCase() === emailLimpo);
    if (jaMembro) {
      toast.warning('Este e-mail já faz parte da equipe.');
      return;
    }

    setEnviando(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from('empresa_convites').insert([
        {
          empresa_id: empresa.id,
          email: emailLimpo,
          nome: novoNome.trim() || null,
          papel: novoPapel,
          permissoes_extras: {},
          convidado_por: user?.id || null,
          status: 'pendente',
        },
      ]);

      if (error) {
        toast.error(`Erro ao pré-cadastrar funcionário: ${error.message}`);
        return;
      }

      toast.success(
        `Convite criado para ${emailLimpo}! Quando a pessoa entrar com esse e-mail, receberá o cargo automaticamente.`
      );
      setNovoNome('');
      setNovoEmail('');
      setNovoPapel('vendedor');
      await carregarEquipe();
    } catch (err) {
      toast.error(`Erro inesperado: ${err.message}`);
    } finally {
      setEnviando(false);
    }
  };

  const handleAlterarPapel = async (membroAlvo, novoCargo) => {
    if (membroAlvo.papel === novoCargo) return;
    if (membroAlvo.papel === 'admin' && membroAlvo.ativo && totalAdminsAtivos <= 1) {
      toast.warning('Não é possível remover o cargo do único Administrador ativo da empresa.');
      return;
    }

    const { error } = await supabase
      .from('empresa_membros')
      .update({ papel: novoCargo })
      .eq('id', membroAlvo.id);

    if (error) {
      toast.error(`Erro ao alterar cargo: ${error.message}`);
      return;
    }

    toast.success(`Cargo atualizado para ${obterInfoPapel(novoCargo).label}.`);
    await carregarEquipe();
    if (membroAlvo.user_id === membroAtual?.user_id) {
      await recarregarAcesso();
    }
  };

  const handleAlternarAtivo = async (membroAlvo) => {
    const vaiDesativar = Boolean(membroAlvo.ativo);
    if (vaiDesativar && membroAlvo.papel === 'admin' && totalAdminsAtivos <= 1) {
      toast.warning('Não é possível desativar o único Administrador ativo da empresa.');
      return;
    }

    const ok = await confirmarAcao({
      title: vaiDesativar ? 'Desativar acesso do funcionário' : 'Reativar acesso do funcionário',
      message: vaiDesativar
        ? `Deseja bloquear o acesso de ${membroAlvo.nome || membroAlvo.email}? Ele não poderá mais abrir o ERP até ser reativado.`
        : `Deseja reativar o acesso de ${membroAlvo.nome || membroAlvo.email}?`,
      confirmText: vaiDesativar ? 'Desativar acesso' : 'Reativar acesso',
      variant: vaiDesativar ? 'danger' : 'primary',
    });
    if (!ok) return;

    const { error } = await supabase
      .from('empresa_membros')
      .update({ ativo: !vaiDesativar })
      .eq('id', membroAlvo.id);

    if (error) {
      toast.error(`Erro ao atualizar status: ${error.message}`);
      return;
    }

    toast.success(vaiDesativar ? 'Acesso desativado.' : 'Acesso reativado!');
    await carregarEquipe();
  };

  const handleRevogarConvite = async (convite) => {
    const ok = await confirmarAcao({
      title: 'Revogar convite',
      message: `Deseja cancelar o pré-cadastro pendente de ${convite.email}?`,
      confirmText: 'Revogar',
      variant: 'danger',
    });
    if (!ok) return;

    const { error } = await supabase
      .from('empresa_convites')
      .update({ status: 'revogado' })
      .eq('id', convite.id);

    if (error) {
      toast.error(`Erro ao revogar convite: ${error.message}`);
      return;
    }

    toast.success('Convite revogado.');
    await carregarEquipe();
  };

  const copiarLinkConvite = async (email) => {
    const url = window.location.origin;
    const msg = `Você foi convidado para o EasyFlow ERP (${empresa?.nome || 'Empresa'}). Acesse ${url} e entre com o e-mail ${email} (crie sua senha ou use "Continuar com o Google").`;
    try {
      await navigator.clipboard.writeText(msg);
      toast.success('Instruções de acesso copiadas! Agora basta colar no WhatsApp.');
    } catch {
      toast.info(`Link de acesso: ${url}`);
    }
  };

  const abrirAjusteFino = (m) => {
    setMembroEditandoPerms(m);
    setExtrasTemp({ ...(m.permissoes_extras || {}) });
  };

  const alternarOverride = (chave, valorPadrao) => {
    setExtrasTemp((prev) => {
      const next = { ...prev };
      const atual = chave in next ? Boolean(next[chave]) : Boolean(valorPadrao);
      const novoValor = !atual;
      if (novoValor === Boolean(valorPadrao)) {
        delete next[chave];
      } else {
        next[chave] = novoValor;
      }
      return next;
    });
  };

  const salvarAjusteFino = async () => {
    if (!membroEditandoPerms || salvandoPerms) return;
    setSalvandoPerms(true);
    try {
      const { error } = await supabase
        .from('empresa_membros')
        .update({ permissoes_extras: extrasTemp })
        .eq('id', membroEditandoPerms.id);

      if (error) {
        toast.error(`Erro ao salvar permissões: ${error.message}`);
        return;
      }
      toast.success('Permissões personalizadas salvas!');
      setMembroEditandoPerms(null);
      await carregarEquipe();
      if (membroEditandoPerms.user_id === membroAtual?.user_id) {
        await recarregarAcesso();
      }
    } finally {
      setSalvandoPerms(false);
    }
  };

  if (migracaoPendente) {
    return (
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-amber-200 p-8 space-y-4">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
            Migração SQL Pendente
          </span>
          <h3 className="text-lg font-bold text-slate-800">Ativar Multi-Usuário SaaS no Supabase</h3>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          O front-end de equipe e permissões já está pronto, mas as tabelas e políticas RLS multi-empresa ainda não foram criadas no banco Supabase.
        </p>
        <p className="text-xs text-slate-500">
          Execute o script <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono">supabase/migrations/20261230_multiusuario_saas_rbac.sql</code> no <strong>SQL Editor</strong> do Supabase e recarregue a página.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* 1. Formulário de Pré-Cadastro / Convite */}
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 overflow-hidden">
        <div className="p-6 sm:p-8 pb-4 border-b border-slate-100">
          <h3 className="text-xl font-bold text-slate-800">Adicionar Funcionário (Pré-cadastro por E-mail)</h3>
          <p className="text-sm text-slate-500 mt-1">
            Cadastre o e-mail e o cargo. Quando a pessoa criar a conta ou entrar com o Google usando este e-mail, ela entra automaticamente na sua empresa com as permissões definidas.
          </p>
        </div>

        <form onSubmit={handleConvidar} className="p-6 sm:p-8 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                Nome do Funcionário
              </label>
              <input
                type="text"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                placeholder="Ex: Maria Silva"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                E-mail de Acesso *
              </label>
              <input
                type="email"
                required
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                placeholder="funcionario@email.com"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5">
                Cargo / Perfil *
              </label>
              <select
                value={novoPapel}
                onChange={(e) => setNovoPapel(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 focus:outline-none focus:bg-white focus:border-[#0F4C81]"
              >
                {PAPEIS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500">
              <strong>{obterInfoPapel(novoPapel).label}:</strong> {obterInfoPapel(novoPapel).descricao}
            </p>
            <button
              type="submit"
              disabled={enviando}
              className="px-5 py-2.5 bg-[#0F4C81] hover:bg-[#0a3863] text-white text-sm font-bold rounded-xl shadow-sm transition-colors disabled:opacity-60 shrink-0"
            >
              {enviando ? 'Salvando convite...' : 'Pré-cadastrar Funcionário'}
            </button>
          </div>
        </form>
      </div>

      {/* 2. Membros da Equipe */}
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 overflow-hidden">
        <div className="p-6 sm:p-8 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-800">Membros da Equipe ({membros.length})</h3>
            <p className="text-xs text-slate-500 mt-0.5">Gerencie cargos, ajustes finos de permissão ou bloqueie acessos.</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
              <tr>
                <th className="px-6 py-3.5">Usuário</th>
                <th className="px-6 py-3.5">Cargo</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {carregando ? (
                <tr>
                  <td colSpan="4" className="px-6 py-8 text-center text-slate-500">Carregando equipe...</td>
                </tr>
              ) : membros.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-6 py-8 text-center text-slate-500">Nenhum membro encontrado.</td>
                </tr>
              ) : (
                membros.map((m) => {
                  const qtdExtras = Object.keys(m.permissoes_extras || {}).length;
                  const ehVoce = m.user_id === membroAtual?.user_id;

                  return (
                    <tr key={m.id} className={!m.ativo ? 'opacity-60 bg-slate-50/50' : ''}>
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800 flex items-center gap-2">
                          <span>{m.nome || m.email}</span>
                          {ehVoce && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#0F4C81] border border-blue-200">
                              Você
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">{m.email}</div>
                        {qtdExtras > 0 && (
                          <div className="text-[11px] font-semibold text-indigo-600 mt-0.5">
                            +{qtdExtras} permissão(ões) personalizada(s)
                          </div>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <select
                          aria-label={`Cargo de ${m.email}`}
                          value={m.papel}
                          onChange={(e) => handleAlterarPapel(m, e.target.value)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none focus:border-[#0F4C81]"
                        >
                          {PAPEIS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                            m.ativo
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {m.ativo ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {m.papel !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => abrirAjusteFino(m)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                            >
                              Ajuste fino
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAlternarAtivo(m)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                              m.ativo
                                ? 'bg-red-50 hover:bg-red-100 text-red-600'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {m.ativo ? 'Desativar' : 'Reativar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Convites Pendentes */}
      {convites.length > 0 && (
        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-slate-100 overflow-hidden">
          <div className="p-6 sm:p-8 pb-4 border-b border-slate-100">
            <h3 className="text-lg font-bold text-slate-800">Convites Pendentes ({convites.length})</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Aguardando o primeiro login do funcionário com o e-mail cadastrado.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {convites.map((c) => {
              const info = obterInfoPapel(c.papel);
              return (
                <div key={c.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-800">{c.nome || c.email}</div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{c.email}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${info.badgeClass}`}>
                        {info.label}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copiarLinkConvite(c.email)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#1B9C85]/10 text-[#1B9C85] hover:bg-[#1B9C85]/20 transition-colors"
                    >
                      Copiar instruções
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevogarConvite(c)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                    >
                      Revogar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Ajuste Fino de Permissões */}
      <Modal
        isOpen={Boolean(membroEditandoPerms)}
        onClose={() => setMembroEditandoPerms(null)}
        closeOnBackdrop
      >
        {membroEditandoPerms && (
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-[#0F4C81] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold">
                  Ajuste Fino — {membroEditandoPerms.nome || membroEditandoPerms.email}
                </h3>
                <p className="text-xs text-blue-100">
                  Cargo base: {obterInfoPapel(membroEditandoPerms.papel).label}. Marque ou desmarque exceções individuais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMembroEditandoPerms(null)}
                aria-label="Fechar modal"
                className="text-white/80 hover:text-white text-xl font-bold px-2"
              >
                &times;
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar space-y-5 flex-1">
              {gruposPermissoes.map(([grupo, itens]) => (
                <div key={grupo} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                    {grupo}
                  </h4>
                  <div className="space-y-1.5">
                    {itens.map((perm) => {
                      const padrao = Boolean(PERMISSOES_POR_PAPEL[membroEditandoPerms.papel]?.[perm.chave]);
                      const temOverride = perm.chave in extrasTemp;
                      const ativo = temOverride ? Boolean(extrasTemp[perm.chave]) : padrao;

                      return (
                        <label
                          key={perm.chave}
                          className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg hover:bg-slate-50 cursor-pointer border border-transparent hover:border-slate-200"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={ativo}
                              onChange={() => alternarOverride(perm.chave, padrao)}
                              className="w-4 h-4 rounded text-[#0F4C81]"
                            />
                            <span className="text-sm text-slate-700 font-medium">{perm.label}</span>
                          </div>
                          {temOverride && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Personalizado
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => setExtrasTemp({})}
                className="text-xs font-semibold text-slate-600 hover:text-[#0F4C81] hover:underline"
              >
                Restaurar padrão do cargo
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMembroEditandoPerms(null)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={salvandoPerms}
                  onClick={salvarAjusteFino}
                  className="px-5 py-2 rounded-lg text-sm font-bold text-white bg-[#0F4C81] hover:bg-[#0a3863] disabled:opacity-60"
                >
                  {salvandoPerms ? 'Salvando...' : 'Salvar Permissões'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
