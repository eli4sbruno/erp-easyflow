-- ============================================================================
-- EasyFlow ERP — Migração SaaS Multi-Empresa + Permissões (RBAC) + RLS
-- Execute no SQL Editor do Supabase (transação única, segura e idempotente).
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Tabelas de Multi-Tenant e Controle de Acesso
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  documento text,
  inscricao_estadual text,
  telefone text,
  email_contato text,
  logo_url text,
  moeda text NOT NULL DEFAULT 'BRL',
  fuso_horario text NOT NULL DEFAULT 'America/Sao_Paulo',
  formato_data text NOT NULL DEFAULT 'DD/MM/YYYY',
  plano text NOT NULL DEFAULT 'starter',
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.empresa_membros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  nome text,
  papel text NOT NULL CHECK (papel IN ('admin', 'financeiro', 'vendedor', 'producao')),
  permissoes_extras jsonb NOT NULL DEFAULT '{}'::jsonb,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_empresa_membros_user_id ON public.empresa_membros(user_id);
CREATE INDEX IF NOT EXISTS idx_empresa_membros_empresa_id ON public.empresa_membros(empresa_id);

CREATE TABLE IF NOT EXISTS public.empresa_convites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  email text NOT NULL,
  nome text,
  papel text NOT NULL CHECK (papel IN ('admin', 'financeiro', 'vendedor', 'producao')),
  permissoes_extras jsonb NOT NULL DEFAULT '{}'::jsonb,
  convidado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aceito', 'revogado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  aceito_em timestamptz
);

CREATE INDEX IF NOT EXISTS idx_empresa_convites_email_status
  ON public.empresa_convites(lower(email), status);

-- ----------------------------------------------------------------------------
-- 2. Funções Auxiliares de Tenant e Permissão (SECURITY DEFINER)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_empresa_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT em.empresa_id
  FROM public.empresa_membros em
  JOIN public.empresas e ON e.id = em.empresa_id
  WHERE em.user_id = auth.uid()
    AND em.ativo = true
    AND e.ativo = true
  ORDER BY em.created_at ASC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_papel()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT em.papel
  FROM public.empresa_membros em
  WHERE em.user_id = auth.uid()
    AND em.empresa_id = public.current_empresa_id()
    AND em.ativo = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.tem_permissao(p_chave text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_papel text;
  v_extras jsonb;
BEGIN
  SELECT em.papel, COALESCE(em.permissoes_extras, '{}'::jsonb)
  INTO v_papel, v_extras
  FROM public.empresa_membros em
  WHERE em.user_id = auth.uid()
    AND em.empresa_id = public.current_empresa_id()
    AND em.ativo = true
  LIMIT 1;

  IF v_papel IS NULL THEN
    RETURN false;
  END IF;

  IF v_papel = 'admin' THEN
    RETURN true;
  END IF;

  -- Override individual por usuário (ajuste fino)
  IF v_extras ? p_chave THEN
    RETURN COALESCE((v_extras ->> p_chave)::boolean, false);
  END IF;

  -- Padrões por perfil (espelha src/services/permissoes.js)
  IF v_papel = 'financeiro' THEN
    RETURN p_chave IN (
      'dashboard.ver', 'dashboard.ver_financeiro',
      'vendas.ver', 'pdv.operar',
      'financeiro.ver', 'financeiro.lancar', 'financeiro.editar', 'financeiro.dre', 'caixa.fechamento',
      'producao.ver', 'clientes.ver', 'estoque.ver'
    );
  ELSIF v_papel = 'vendedor' THEN
    RETURN p_chave IN (
      'dashboard.ver',
      'vendas.ver', 'vendas.criar_editar', 'pdv.operar', 'caixa.fechamento',
      'producao.ver', 'clientes.ver', 'clientes.editar', 'estoque.ver'
    );
  ELSIF v_papel = 'producao' THEN
    RETURN p_chave IN (
      'dashboard.ver',
      'producao.ver', 'producao.editar',
      'clientes.ver', 'estoque.ver', 'estoque.movimentar'
    );
  END IF;

  RETURN false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. RPC de Onboarding / Resolução de Acesso no Login
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.resolver_acesso_usuario()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_nome_meta text := COALESCE(auth.jwt() -> 'user_metadata' ->> 'full_name', split_part(v_email, '@', 1));
  v_membro record;
  v_empresa record;
  v_convite record;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'sem_acesso');
  END IF;

  -- 1) Já existe vínculo na empresa_membros?
  SELECT * INTO v_membro
  FROM public.empresa_membros
  WHERE user_id = v_uid
  ORDER BY ativo DESC, created_at ASC
  LIMIT 1;

  IF FOUND THEN
    SELECT * INTO v_empresa FROM public.empresas WHERE id = v_membro.empresa_id;
    IF NOT v_membro.ativo OR NOT COALESCE(v_empresa.ativo, false) THEN
      RETURN jsonb_build_object(
        'status', 'inativo',
        'empresa', to_jsonb(v_empresa),
        'membro', to_jsonb(v_membro)
      );
    END IF;
    RETURN jsonb_build_object(
      'status', 'autorizado',
      'empresa', to_jsonb(v_empresa),
      'membro', to_jsonb(v_membro)
    );
  END IF;

  -- 2) Existe convite pendente para este e-mail?
  IF v_email <> '' THEN
    SELECT * INTO v_convite
    FROM public.empresa_convites
    WHERE lower(trim(email)) = v_email
      AND status = 'pendente'
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
      INSERT INTO public.empresa_membros (empresa_id, user_id, email, nome, papel, permissoes_extras, ativo)
      VALUES (
        v_convite.empresa_id,
        v_uid,
        v_email,
        COALESCE(NULLIF(trim(v_convite.nome), ''), v_nome_meta),
        v_convite.papel,
        COALESCE(v_convite.permissoes_extras, '{}'::jsonb),
        true
      )
      ON CONFLICT (empresa_id, user_id) DO UPDATE
        SET papel = EXCLUDED.papel,
            permissoes_extras = EXCLUDED.permissoes_extras,
            ativo = true,
            updated_at = now()
      RETURNING * INTO v_membro;

      UPDATE public.empresa_convites
      SET status = 'aceito', aceito_em = now()
      WHERE id = v_convite.id;

      SELECT * INTO v_empresa FROM public.empresas WHERE id = v_membro.empresa_id;

      RETURN jsonb_build_object(
        'status', 'autorizado',
        'empresa', to_jsonb(v_empresa),
        'membro', to_jsonb(v_membro)
      );
    END IF;
  END IF;

  -- 3) Usuário sem vínculo e sem convite
  RETURN jsonb_build_object('status', 'sem_acesso');
END;
$$;

-- RPC opcional para modo SaaS aberto (quando PERMITIR_AUTO_CADASTRO_EMPRESA = true)
CREATE OR REPLACE FUNCTION public.criar_empresa_inicial(p_nome_empresa text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_nome_meta text := COALESCE(auth.jwt() -> 'user_metadata' ->> 'full_name', split_part(v_email, '@', 1));
  v_empresa record;
  v_membro record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.empresa_membros WHERE user_id = v_uid) THEN
    RETURN public.resolver_acesso_usuario();
  END IF;

  INSERT INTO public.empresas (nome, email_contato)
  VALUES (COALESCE(NULLIF(trim(p_nome_empresa), ''), 'Minha Empresa'), v_email)
  RETURNING * INTO v_empresa;

  INSERT INTO public.empresa_membros (empresa_id, user_id, email, nome, papel, ativo)
  VALUES (v_empresa.id, v_uid, v_email, v_nome_meta, 'admin', true)
  RETURNING * INTO v_membro;

  RETURN jsonb_build_object(
    'status', 'autorizado',
    'empresa', to_jsonb(v_empresa),
    'membro', to_jsonb(v_membro)
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Bootstrap da Empresa Atual + Coluna empresa_id em Todas as Tabelas
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_empresa_id uuid;
  v_owner_id uuid;
  v_owner_email text;
  v_owner_nome text;
  v_nome_empresa text;
  v_tbl text;
  v_tabelas text[] := ARRAY[
    'configuracoes_empresa',
    'clientes',
    'interacoes_clientes',
    'produtos',
    'depositos',
    'estoque_ledger',
    'estoque_saldos',
    'movimentacoes_estoque',
    'vendas',
    'itens_venda',
    'producao',
    'transacoes',
    'agenda'
  ];
BEGIN
  -- 4.1) Reaproveita empresa existente ou cria empresa inicial com os dados atuais
  SELECT id INTO v_empresa_id FROM public.empresas ORDER BY created_at ASC LIMIT 1;

  IF v_empresa_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'configuracoes_empresa') THEN
      EXECUTE 'SELECT nome_empresa FROM public.configuracoes_empresa LIMIT 1' INTO v_nome_empresa;
    END IF;

    INSERT INTO public.empresas (nome)
    VALUES (COALESCE(NULLIF(trim(v_nome_empresa), ''), 'EasyFlow Gráfica'))
    RETURNING id INTO v_empresa_id;
  END IF;

  -- 4.2) Vincula o proprietário atual (ou primeiro usuário de auth.users) como Admin
  IF NOT EXISTS (SELECT 1 FROM public.empresa_membros WHERE empresa_id = v_empresa_id AND papel = 'admin') THEN
    SELECT id, lower(email), COALESCE(raw_user_meta_data ->> 'full_name', split_part(email, '@', 1))
    INTO v_owner_id, v_owner_email, v_owner_nome
    FROM auth.users
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_owner_id IS NOT NULL THEN
      INSERT INTO public.empresa_membros (empresa_id, user_id, email, nome, papel, ativo)
      VALUES (v_empresa_id, v_owner_id, v_owner_email, v_owner_nome, 'admin', true)
      ON CONFLICT (empresa_id, user_id) DO NOTHING;
    END IF;
  END IF;

  -- 4.3) Adiciona empresa_id + backfill + DEFAULT + índice + RLS restritivo em cada tabela existente
  FOREACH v_tbl IN ARRAY v_tabelas LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = v_tbl AND table_type = 'BASE TABLE'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE',
        v_tbl
      );
      EXECUTE format(
        'UPDATE public.%I SET empresa_id = %L WHERE empresa_id IS NULL',
        v_tbl, v_empresa_id
      );
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN empresa_id SET DEFAULT public.current_empresa_id()',
        v_tbl
      );
      EXECUTE format(
        'ALTER TABLE public.%I ALTER COLUMN empresa_id SET NOT NULL',
        v_tbl
      );
      EXECUTE format(
        'CREATE INDEX IF NOT EXISTS %I ON public.%I(empresa_id)',
        'idx_' || v_tbl || '_empresa_id', v_tbl
      );

      -- Ativa RLS e garante política RESTRICTIVE de isolamento por tenant
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tbl);
      EXECUTE format('DROP POLICY IF EXISTS saas_tenant_isolation ON public.%I', v_tbl);
      EXECUTE format(
        'CREATE POLICY saas_tenant_isolation ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (empresa_id = public.current_empresa_id()) WITH CHECK (empresa_id = public.current_empresa_id())',
        v_tbl
      );

      -- Garante ao menos uma policy permissiva de acesso dentro do próprio tenant
      EXECUTE format('DROP POLICY IF EXISTS saas_tenant_member_access ON public.%I', v_tbl);
      EXECUTE format(
        'CREATE POLICY saas_tenant_member_access ON public.%I FOR ALL TO authenticated USING (empresa_id = public.current_empresa_id()) WITH CHECK (empresa_id = public.current_empresa_id())',
        v_tbl
      );
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 5. Políticas RLS nas Tabelas de Tenant / Equipe + Restrições de Cargo
-- ----------------------------------------------------------------------------
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saas_empresas_select ON public.empresas;
CREATE POLICY saas_empresas_select ON public.empresas
  FOR SELECT TO authenticated
  USING (id = public.current_empresa_id());

DROP POLICY IF EXISTS saas_empresas_update ON public.empresas;
CREATE POLICY saas_empresas_update ON public.empresas
  FOR UPDATE TO authenticated
  USING (id = public.current_empresa_id() AND public.tem_permissao('configuracoes.empresa'))
  WITH CHECK (id = public.current_empresa_id() AND public.tem_permissao('configuracoes.empresa'));

ALTER TABLE public.empresa_membros ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saas_membros_select ON public.empresa_membros;
CREATE POLICY saas_membros_select ON public.empresa_membros
  FOR SELECT TO authenticated
  USING (empresa_id = public.current_empresa_id());

DROP POLICY IF EXISTS saas_membros_admin_write ON public.empresa_membros;
CREATE POLICY saas_membros_admin_write ON public.empresa_membros
  FOR ALL TO authenticated
  USING (empresa_id = public.current_empresa_id() AND public.tem_permissao('configuracoes.equipe'))
  WITH CHECK (empresa_id = public.current_empresa_id() AND public.tem_permissao('configuracoes.equipe'));

ALTER TABLE public.empresa_convites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saas_convites_admin ON public.empresa_convites;
CREATE POLICY saas_convites_admin ON public.empresa_convites
  FOR ALL TO authenticated
  USING (empresa_id = public.current_empresa_id() AND public.tem_permissao('configuracoes.equipe'))
  WITH CHECK (empresa_id = public.current_empresa_id() AND public.tem_permissao('configuracoes.equipe'));

-- Restrições finas de cargo no banco (AS RESTRICTIVE — somam ao isolamento por empresa_id)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'transacoes') THEN
    DROP POLICY IF EXISTS saas_rbac_transacoes_read ON public.transacoes;
    CREATE POLICY saas_rbac_transacoes_read ON public.transacoes
      AS RESTRICTIVE FOR SELECT TO authenticated
      USING (
        public.tem_permissao('financeiro.ver')
        OR public.tem_permissao('pdv.operar')
        OR public.tem_permissao('vendas.criar_editar')
        OR public.tem_permissao('caixa.fechamento')
      );

    DROP POLICY IF EXISTS saas_rbac_transacoes_delete ON public.transacoes;
    CREATE POLICY saas_rbac_transacoes_delete ON public.transacoes
      AS RESTRICTIVE FOR DELETE TO authenticated
      USING (public.tem_permissao('financeiro.excluir'));
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'configuracoes_empresa') THEN
    DROP POLICY IF EXISTS saas_rbac_config_write ON public.configuracoes_empresa;
    CREATE POLICY saas_rbac_config_write ON public.configuracoes_empresa
      AS RESTRICTIVE FOR INSERT TO authenticated
      WITH CHECK (public.tem_permissao('configuracoes.empresa'));

    DROP POLICY IF EXISTS saas_rbac_config_update ON public.configuracoes_empresa;
    CREATE POLICY saas_rbac_config_update ON public.configuracoes_empresa
      AS RESTRICTIVE FOR UPDATE TO authenticated
      USING (public.tem_permissao('configuracoes.empresa'))
      WITH CHECK (public.tem_permissao('configuracoes.empresa'));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. View vw_reposicao_estoque respeitando RLS do usuário logado
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.views WHERE table_schema = 'public' AND table_name = 'vw_reposicao_estoque') THEN
    EXECUTE 'ALTER VIEW public.vw_reposicao_estoque SET (security_invoker = true)';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. Atualiza get_dashboard_summary preservando a assinatura existente (com filtro empresa_id)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_arg_type text;
BEGIN
  SELECT pg_get_function_identity_arguments(oid)
  INTO v_arg_type
  FROM pg_proc
  WHERE proname = 'get_dashboard_summary'
    AND pronamespace = 'public'::regnamespace
  LIMIT 1;

  IF v_arg_type IS NOT NULL THEN
    EXECUTE format($fn$
      CREATE OR REPLACE FUNCTION public.get_dashboard_summary(%s)
      RETURNS json
      LANGUAGE plpgsql
      SECURITY DEFINER
      SET search_path = public
      AS $body$
      DECLARE
        v_empresa_id uuid := public.current_empresa_id();
        v_ver_fin boolean := public.tem_permissao('dashboard.ver_financeiro');
        total_vendas numeric := 0;
        total_pdv numeric := 0;
        receitas numeric := 0;
        despesas numeric := 0;
        alertas_estoque integer := 0;
      BEGIN
        IF v_empresa_id IS NULL THEN
          RETURN json_build_object(
            'faturamento_total', 0,
            'saldo_liquido', 0,
            'alertas_estoque', 0
          );
        END IF;

        IF v_ver_fin THEN
          SELECT COALESCE(SUM(valor_total), 0) INTO total_vendas
          FROM public.vendas
          WHERE empresa_id = v_empresa_id
            AND created_at >= mes_inicio
            AND COALESCE(status, '') NOT IN ('Orçamento', 'Cancelada', 'Cancelado');

          SELECT COALESCE(SUM(valor), 0) INTO total_pdv
          FROM public.transacoes
          WHERE empresa_id = v_empresa_id
            AND created_at >= mes_inicio
            AND tipo = 'receita'
            AND venda_id IS NULL
            AND status = 'Pago';

          SELECT COALESCE(SUM(valor), 0) INTO receitas
          FROM public.transacoes
          WHERE empresa_id = v_empresa_id
            AND data_vencimento >= mes_inicio::date
            AND tipo = 'receita'
            AND status = 'Pago';

          SELECT COALESCE(SUM(valor), 0) INTO despesas
          FROM public.transacoes
          WHERE empresa_id = v_empresa_id
            AND data_vencimento >= mes_inicio::date
            AND tipo = 'despesa'
            AND status = 'Pago';
        END IF;

        SELECT COUNT(*) INTO alertas_estoque
        FROM public.produtos
        WHERE empresa_id = v_empresa_id
          AND COALESCE(ativo, true) = true
          AND LOWER(COALESCE(categoria, '')) NOT IN ('serviço', 'servico')
          AND quantidade_atual <= COALESCE(estoque_minimo, 5);

        RETURN json_build_object(
          'faturamento_total', total_vendas + total_pdv,
          'saldo_liquido', receitas - despesas,
          'alertas_estoque', alertas_estoque
        );
      END;
      $body$;
    $fn$, v_arg_type);
  END IF;
END $$;

COMMIT;
