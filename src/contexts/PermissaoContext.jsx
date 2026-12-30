import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/supabaseClient';
import { avaliarPermissao } from '@/services/permissoes';
import { obterNicho, resolverConfigModulos, MODULOS_PADRAO_FALLBACK } from '@/services/nichos';

const PermissaoContext = createContext({
  session: null,
  empresa: null,
  membro: null,
  papel: 'admin',
  permissoesExtras: {},
  nichoAtual: obterNicho('outro'),
  configModulos: MODULOS_PADRAO_FALLBACK,
  moduloAtivo: () => true,
  statusAcesso: 'carregando', // 'carregando' | 'autorizado' | 'sem_acesso' | 'inativo' | 'legado'
  migracaoPendente: false,
  carregandoAcesso: true,
  isAdmin: true,
  pode: () => true,
  recarregarAcesso: async () => {},
});

const isRpcAusente = (error) => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('function public.resolver_acesso_usuario')
  );
};

export function PermissaoProvider({ session, children }) {
  const [statusAcesso, setStatusAcesso] = useState('carregando');
  const [empresa, setEmpresa] = useState(null);
  const [membro, setMembro] = useState(null);
  const [migracaoPendente, setMigracaoPendente] = useState(false);

  const carregarAcesso = useCallback(async () => {
    if (!session?.user) {
      setEmpresa(null);
      setMembro(null);
      setStatusAcesso('sem_acesso');
      setMigracaoPendente(false);
      return;
    }

    setStatusAcesso('carregando');
    try {
      const { data, error } = await supabase.rpc('resolver_acesso_usuario');

      if (error) {
        // Fallback gracioso enquanto a migração SQL multi-tenant não foi executada no Supabase
        if (isRpcAusente(error)) {
          setMigracaoPendente(true);
          setEmpresa({ id: null, nome: 'ERP EasyFlow' });
          setMembro({
            user_id: session.user.id,
            email: session.user.email,
            nome: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Admin',
            papel: 'admin',
            permissoes_extras: {},
            ativo: true,
          });
          setStatusAcesso('legado');
          return;
        }
        console.error('Erro ao resolver acesso do usuário:', error);
        setStatusAcesso('sem_acesso');
        return;
      }

      setMigracaoPendente(false);

      if (data?.status === 'autorizado' && data?.membro) {
        setEmpresa(data.empresa || null);
        setMembro(data.membro);
        setStatusAcesso('autorizado');
      } else if (data?.status === 'inativo') {
        setEmpresa(data.empresa || null);
        setMembro(data.membro || null);
        setStatusAcesso('inativo');
      } else {
        setEmpresa(null);
        setMembro(null);
        setStatusAcesso('sem_acesso');
      }
    } catch (err) {
      console.error('Exceção ao resolver acesso:', err);
      setStatusAcesso('sem_acesso');
    }
  }, [session]);

  useEffect(() => {
    carregarAcesso();
  }, [carregarAcesso]);

  const papel = membro?.papel || 'admin';
  const permissoesExtras = useMemo(() => membro?.permissoes_extras || {}, [membro]);
  const nichoAtual = useMemo(() => obterNicho(empresa?.segmento), [empresa?.segmento]);
  const configModulos = useMemo(() => resolverConfigModulos(empresa), [empresa]);

  const moduloAtivo = useCallback(
    (chave) => {
      if (statusAcesso === 'legado') return true;
      return Boolean(configModulos[chave]);
    },
    [statusAcesso, configModulos]
  );

  const pode = useCallback(
    (chave) => {
      if (statusAcesso === 'legado') return true;
      if (statusAcesso !== 'autorizado') return false;
      return avaliarPermissao(papel, permissoesExtras, chave);
    },
    [statusAcesso, papel, permissoesExtras]
  );

  const valor = useMemo(
    () => ({
      session,
      empresa,
      membro,
      papel,
      permissoesExtras,
      nichoAtual,
      configModulos,
      moduloAtivo,
      statusAcesso,
      migracaoPendente,
      carregandoAcesso: statusAcesso === 'carregando',
      isAdmin: statusAcesso === 'legado' || (statusAcesso === 'autorizado' && papel === 'admin'),
      pode,
      recarregarAcesso: carregarAcesso,
    }),
    [session, empresa, membro, papel, permissoesExtras, nichoAtual, configModulos, moduloAtivo, statusAcesso, migracaoPendente, pode, carregarAcesso]
  );

  return <PermissaoContext.Provider value={valor}>{children}</PermissaoContext.Provider>;
}

export function usePermissoes() {
  return useContext(PermissaoContext);
}
