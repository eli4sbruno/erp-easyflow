// Matriz central de papéis e permissões do EasyFlow ERP (espelha a função SQL public.tem_permissao)

export const PERMITIR_AUTO_CADASTRO_EMPRESA = true;

export const PAPEIS = [
  {
    id: 'admin',
    label: 'Administrador',
    descricao: 'Acesso total à empresa, financeiro, cancelamentos, estoque e gestão da equipe.',
    badgeClass: 'bg-blue-100 text-[#0F4C81] border-blue-200',
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    descricao: 'Controle financeiro completo, DRE, fechamento de caixa e consulta de vendas/estoque.',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    id: 'vendedor',
    label: 'Vendedor / Caixa',
    descricao: 'Criação de pedidos/orçamentos, Caixa Rápido (PDV), fechamento de turno, clientes e consulta de estoque.',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  {
    id: 'producao',
    label: 'Produção',
    descricao: 'Gestão de Ordens de Serviço (Kanban/Histórico), consulta e movimentação de materiais no estoque.',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
];

export const CATALOGO_PERMISSOES = [
  { chave: 'dashboard.ver', grupo: 'Dashboard', label: 'Acessar Dashboard' },
  { chave: 'dashboard.ver_financeiro', grupo: 'Dashboard', label: 'Ver Saldo Líquido e Faturamento no Dashboard' },

  { chave: 'vendas.ver', grupo: 'Vendas & PDV', label: 'Visualizar Vendas e Orçamentos' },
  { chave: 'vendas.criar_editar', grupo: 'Vendas & PDV', label: 'Criar e editar pedidos/orçamentos' },
  { chave: 'vendas.cancelar', grupo: 'Vendas & PDV', label: 'Cancelar vendas' },
  { chave: 'pdv.operar', grupo: 'Vendas & PDV', label: 'Operar Caixa Rápido (PDV / F12)' },

  { chave: 'financeiro.ver', grupo: 'Financeiro', label: 'Visualizar módulo Financeiro' },
  { chave: 'financeiro.lancar', grupo: 'Financeiro', label: 'Criar lançamentos e confirmar pagamentos' },
  { chave: 'financeiro.editar', grupo: 'Financeiro', label: 'Editar e cancelar lançamentos' },
  { chave: 'financeiro.excluir', grupo: 'Financeiro', label: 'Excluir lançamentos financeiros' },
  { chave: 'financeiro.dre', grupo: 'Financeiro', label: 'Visualizar DRE Simplificado' },
  { chave: 'caixa.fechamento', grupo: 'Financeiro', label: 'Acessar Fechamento de Caixa / Sangria' },

  { chave: 'producao.ver', grupo: 'Produção (O.S.)', label: 'Visualizar Ordens de Serviço' },
  { chave: 'producao.editar', grupo: 'Produção (O.S.)', label: 'Criar, editar e mover O.S. no Kanban' },
  { chave: 'producao.cancelar', grupo: 'Produção (O.S.)', label: 'Cancelar Ordens de Serviço' },

  { chave: 'clientes.ver', grupo: 'Clientes', label: 'Visualizar Clientes e Funil CRM' },
  { chave: 'clientes.editar', grupo: 'Clientes', label: 'Cadastrar e editar clientes' },
  { chave: 'clientes.inativar', grupo: 'Clientes', label: 'Inativar clientes' },

  { chave: 'estoque.ver', grupo: 'Estoque', label: 'Visualizar Estoque, Histórico e Gráficos' },
  { chave: 'estoque.movimentar', grupo: 'Estoque', label: 'Registrar entradas e saídas manuais' },
  { chave: 'estoque.gerenciar', grupo: 'Estoque', label: 'Cadastrar, editar e inativar produtos' },

  { chave: 'configuracoes.empresa', grupo: 'Configurações', label: 'Editar dados da empresa' },
  { chave: 'configuracoes.equipe', grupo: 'Configurações', label: 'Gerenciar equipe, convites e permissões' },
];

export const PERMISSOES_POR_PAPEL = {
  admin: Object.fromEntries(CATALOGO_PERMISSOES.map((p) => [p.chave, true])),

  financeiro: {
    'dashboard.ver': true,
    'dashboard.ver_financeiro': true,
    'vendas.ver': true,
    'vendas.criar_editar': false,
    'vendas.cancelar': false,
    'pdv.operar': true,
    'financeiro.ver': true,
    'financeiro.lancar': true,
    'financeiro.editar': true,
    'financeiro.excluir': false,
    'financeiro.dre': true,
    'caixa.fechamento': true,
    'producao.ver': true,
    'producao.editar': false,
    'producao.cancelar': false,
    'clientes.ver': true,
    'clientes.editar': false,
    'clientes.inativar': false,
    'estoque.ver': true,
    'estoque.movimentar': false,
    'estoque.gerenciar': false,
    'configuracoes.empresa': false,
    'configuracoes.equipe': false,
  },

  vendedor: {
    'dashboard.ver': true,
    'dashboard.ver_financeiro': false,
    'vendas.ver': true,
    'vendas.criar_editar': true,
    'vendas.cancelar': false,
    'pdv.operar': true,
    'financeiro.ver': false,
    'financeiro.lancar': false,
    'financeiro.editar': false,
    'financeiro.excluir': false,
    'financeiro.dre': false,
    'caixa.fechamento': true,
    'producao.ver': true,
    'producao.editar': false,
    'producao.cancelar': false,
    'clientes.ver': true,
    'clientes.editar': true,
    'clientes.inativar': false,
    'estoque.ver': true,
    'estoque.movimentar': false,
    'estoque.gerenciar': false,
    'configuracoes.empresa': false,
    'configuracoes.equipe': false,
  },

  producao: {
    'dashboard.ver': true,
    'dashboard.ver_financeiro': false,
    'vendas.ver': false,
    'vendas.criar_editar': false,
    'vendas.cancelar': false,
    'pdv.operar': false,
    'financeiro.ver': false,
    'financeiro.lancar': false,
    'financeiro.editar': false,
    'financeiro.excluir': false,
    'financeiro.dre': false,
    'caixa.fechamento': false,
    'producao.ver': true,
    'producao.editar': true,
    'producao.cancelar': false,
    'clientes.ver': true,
    'clientes.editar': false,
    'clientes.inativar': false,
    'estoque.ver': true,
    'estoque.movimentar': true,
    'estoque.gerenciar': false,
    'configuracoes.empresa': false,
    'configuracoes.equipe': false,
  },
};

export function obterInfoPapel(papelId) {
  return (
    PAPEIS.find((p) => p.id === papelId) || {
      id: papelId || 'admin',
      label: papelId || 'Usuário',
      descricao: '',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

export function avaliarPermissao(papel, permissoesExtras, chave) {
  const papelNorm = String(papel || '').trim().toLowerCase();
  if (papelNorm === 'admin') return true;
  if (permissoesExtras && typeof permissoesExtras === 'object' && chave in permissoesExtras) {
    return Boolean(permissoesExtras[chave]);
  }
  const mapaPapel = PERMISSOES_POR_PAPEL[papelNorm];
  return Boolean(mapaPapel && mapaPapel[chave]);
}

export function primeiraRotaPermitida(papel, permissoesExtras, configModulos = null) {
  const modAtivo = (chave) => !configModulos || configModulos[chave] !== false;
  const candidatas = [
    { rota: '/dashboard', perm: 'dashboard.ver' },
    { rota: '/vendas', perm: 'vendas.ver' },
    { rota: '/producao', perm: 'producao.ver', modulo: 'producao' },
    { rota: '/financeiro', perm: 'financeiro.ver' },
    { rota: '/clientes', perm: 'clientes.ver' },
    { rota: '/estoque', perm: 'estoque.ver', modulo: 'estoque' },
    { rota: '/configuracoes', perm: 'configuracoes.empresa' },
  ];
  const achada = candidatas.find(
    (c) =>
      (!c.modulo || modAtivo(c.modulo)) &&
      avaliarPermissao(papel, permissoesExtras, c.perm)
  );
  return achada ? achada.rota : '/dashboard';
}
