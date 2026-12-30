// Catálogo oficial de nichos atendidos pelo EasyFlow ERP

export const MODULOS_PADRAO_FALLBACK = {
  producao: true,
  estoque: true,
  pdv: true,
  calculadora_m2: true,
};

export const NICHOS = [
  {
    id: 'grafica',
    nome: 'Gráfica & Comunicação Visual',
    exemplos: 'Gráficas rápidas, adesivos, banners, fachadas, papelaria e brindes',
    destaques: ['Vendas & Orçamentos', 'PDV', 'Produção / O.S.', 'Estoque', 'Cálculo m²'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: true,
      calculadora_m2: true,
    },
    rotulos: {
      moduloProducao: 'Produção',
      moduloProducaoHeader: 'Controle de Produção',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'varejo',
    nome: 'Comércio & Varejo',
    exemplos: 'Lojas de roupas, papelarias, presentes, conveniência e utilidades',
    destaques: ['Caixa Rápido (PDV)', 'Estoque SKU/EAN', 'Vendas', 'Financeiro & DRE'],
    modulosPadrao: {
      producao: false,
      estoque: true,
      pdv: true,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Ordens de Serviço',
      moduloProducaoHeader: 'Ordens de Serviço',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'assistencia',
    nome: 'Assistência Técnica & Manutenção',
    exemplos: 'Celulares, informática, eletrônicos e eletrodomésticos',
    destaques: ['Ordens de Serviço', 'Orçamentos PDF', 'Estoque de Peças', 'Financeiro'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: true,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Ordens de Serviço',
      moduloProducaoHeader: 'Ordens de Serviço (Bancada)',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'sob_medida',
    nome: 'Marcenaria, Vidraçaria & Sob Medida',
    exemplos: 'Móveis planejados, vidraçarias, serralherias, toldos e esquadrias',
    destaques: ['Cálculo m² (L × A)', 'Produção / O.S.', 'Sinal 50/50', 'Matéria-prima'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: false,
      calculadora_m2: true,
    },
    rotulos: {
      moduloProducao: 'Produção',
      moduloProducaoHeader: 'Controle de Produção',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'personalizados',
    nome: 'Confecção, Estamparia & Personalizados',
    exemplos: 'Camisetas, canecas, bordados, uniformes e papelaria personalizada',
    destaques: ['Produção / O.S.', 'Orçamentos WhatsApp', 'Insumos', 'PDV'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: true,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Produção',
      moduloProducaoHeader: 'Controle de Produção',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'automotivo',
    nome: 'Oficina & Estética Automotiva',
    exemplos: 'Oficinas mecânicas, lava-jato, polimento, insulfilm e som',
    destaques: ['Ordens de Serviço', 'Peças & Produtos', 'Orçamentos', 'Fluxo de Caixa'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: true,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Ordens de Serviço',
      moduloProducaoHeader: 'Ordens de Serviço',
      acaoNovaOS: 'Nova O.S.',
    },
  },
  {
    id: 'servicos',
    nome: 'Prestação de Serviços & Agências',
    exemplos: 'Design, marketing, instalações, consultoria, reformas e eventos',
    destaques: ['Orçamentos PDF', 'Projetos / O.S.', 'CRM Funil', 'Financeiro & DRE'],
    modulosPadrao: {
      producao: true,
      estoque: false,
      pdv: false,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Projetos / O.S.',
      moduloProducaoHeader: 'Gestão de Projetos e O.S.',
      acaoNovaOS: 'Novo Projeto',
    },
  },
  {
    id: 'outro',
    nome: 'Outro Negócio (Personalizado)',
    exemplos: 'Configure livremente os módulos ideais para a sua operação',
    destaques: ['Todos os módulos', 'Personalizável', 'Multi-usuário', 'Financeiro'],
    modulosPadrao: {
      producao: true,
      estoque: true,
      pdv: true,
      calculadora_m2: false,
    },
    rotulos: {
      moduloProducao: 'Produção',
      moduloProducaoHeader: 'Controle de Produção',
      acaoNovaOS: 'Nova O.S.',
    },
  },
];

export function obterNicho(segmentoId) {
  return NICHOS.find((n) => n.id === segmentoId) || NICHOS[NICHOS.length - 1];
}

export function resolverConfigModulos(empresa) {
  const nicho = obterNicho(empresa?.segmento);
  const raw = empresa?.config_modulos;
  if (raw && typeof raw === 'object' && Object.keys(raw).length > 0) {
    return {
      producao: raw.producao !== false,
      estoque: raw.estoque !== false,
      pdv: raw.pdv !== false,
      calculadora_m2: Boolean(raw.calculadora_m2),
    };
  }
  if (!empresa?.segmento) {
    return { ...MODULOS_PADRAO_FALLBACK };
  }
  return { ...nicho.modulosPadrao };
}
