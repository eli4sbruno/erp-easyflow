-- ============================================================================
-- EasyFlow ERP — Suporte Multi-Nicho & Onboarding SaaS (Seleção de Negócio)
-- Execute no SQL Editor do Supabase (transação única, segura e idempotente).
-- ============================================================================

BEGIN;

-- 1) Adiciona segmento e configuração de módulos por empresa
ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS segmento text NOT NULL DEFAULT 'outro';

ALTER TABLE public.empresas
  ADD COLUMN IF NOT EXISTS config_modulos jsonb NOT NULL DEFAULT '{"producao": true, "estoque": true, "pdv": true, "calculadora_m2": false}'::jsonb;

-- 2) Remove assinatura antiga de 1 argumento para evitar sobrecarga de RPC
DROP FUNCTION IF EXISTS public.criar_empresa_inicial(text);

-- 3) Cria nova RPC criar_empresa_inicial com segmento, módulos e setup inicial pronto
CREATE OR REPLACE FUNCTION public.criar_empresa_inicial(
  p_nome_empresa text,
  p_segmento text DEFAULT 'outro',
  p_config_modulos jsonb DEFAULT NULL,
  p_telefone text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(trim(COALESCE(auth.jwt() ->> 'email', '')));
  v_nome_meta text := COALESCE(auth.jwt() -> 'user_metadata' ->> 'full_name', split_part(v_email, '@', 1));
  v_seg text := COALESCE(NULLIF(trim(lower(p_segmento)), ''), 'outro');
  v_modulos jsonb := COALESCE(
    p_config_modulos,
    '{"producao": true, "estoque": true, "pdv": true, "calculadora_m2": false}'::jsonb
  );
  v_nome_final text := COALESCE(NULLIF(trim(p_nome_empresa), ''), 'Minha Empresa');
  v_tel_limpo text := NULLIF(regexp_replace(COALESCE(p_telefone, ''), '\D', '', 'g'), '');
  v_empresa record;
  v_membro record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.empresa_membros WHERE user_id = v_uid) THEN
    RETURN public.resolver_acesso_usuario();
  END IF;

  INSERT INTO public.empresas (nome, telefone, email_contato, segmento, config_modulos)
  VALUES (v_nome_final, v_tel_limpo, v_email, v_seg, v_modulos)
  RETURNING * INTO v_empresa;

  INSERT INTO public.empresa_membros (empresa_id, user_id, email, nome, papel, ativo)
  VALUES (v_empresa.id, v_uid, v_email, v_nome_meta, 'admin', true)
  RETURNING * INTO v_membro;

  -- Cria configuração inicial da empresa (se a tabela existir)
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'configuracoes_empresa'
  ) THEN
    INSERT INTO public.configuracoes_empresa (user_id, empresa_id, nome_empresa, telefone, email_contato)
    VALUES (v_uid, v_empresa.id, v_nome_final, v_tel_limpo, v_email)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Cria depósito padrão para o novo tenant (se a tabela existir)
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'depositos'
  ) THEN
    INSERT INTO public.depositos (nome, empresa_id)
    VALUES ('Estoque Principal', v_empresa.id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'autorizado',
    'empresa', to_jsonb(v_empresa),
    'membro', to_jsonb(v_membro)
  );
END;
$$;

COMMIT;
