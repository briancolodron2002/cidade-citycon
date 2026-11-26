import { Achievement, ActiveGameEvent, PolicyDefinition } from '../types/game';

export const MUNICIPAL_POLICIES: PolicyDefinition[] = [
  {
    id: 'iluminacao_led',
    title: 'Plano de Iluminação Pública LED',
    category: 'seguranca',
    cost: 120000,
    monthlyCost: 3500,
    implementationDays: 10,
    minCouncilSupport: 40,
    description:
      'Moderniza a rede de iluminação dos bairros periféricos e vias centrais, reduzindo pontos cegos noturnos.',
    effectsSummary: '+10 Segurança urbana · +4 Felicidade · -15% risco de furtos noturnos',
  },
  {
    id: 'guarda_comunitaria',
    title: 'Guarda Municipal Preventiva',
    category: 'seguranca',
    cost: 180000,
    monthlyCost: 9000,
    implementationDays: 14,
    minCouncilSupport: 45,
    description:
      'Patrulhamento de proximidade integrado com escolas, praças e prevenção ao uso problemático de substâncias.',
    effectsSummary: '+14 Segurança · +6 Apoio comunitário · Reduz vandalismo',
  },
  {
    id: 'moradia_popular',
    title: 'Programa Minha Casa Municipal',
    category: 'habitacao',
    cost: 280000,
    monthlyCost: 6500,
    implementationDays: 18,
    minCouncilSupport: 45,
    description:
      'Subsídio habitacional e crédito fundiário para famílias de baixa renda e mediação de conflitos de aluguel.',
    effectsSummary: '+12 Habitação · -10 Desigualdade · Reduz conflitos fundiários',
  },
  {
    id: 'regularizacao_fundiaria',
    title: 'Regularização Fundiária e Mediação',
    category: 'habitacao',
    cost: 110000,
    monthlyCost: 2500,
    implementationDays: 12,
    minCouncilSupport: 35,
    description:
      'Concede títulos de posse e cria mesa jurídica permanente para solucionar ocupações sem uso da força.',
    effectsSummary: 'Resolve conflitos fundiários · +8 Popularidade · +6 Estabilidade jurídica',
  },
  {
    id: 'incentivo_industrial',
    title: 'Pacote de Atração de Empresas',
    category: 'economia',
    cost: 220000,
    monthlyCost: 5000,
    implementationDays: 15,
    minCouncilSupport: 50,
    description:
      'Simplifica alvarás digitais e oferece infraestrutura para empresas comerciais e industriais.',
    effectsSummary: '+15 Desenvolvimento econômico · +10% Arrecadação de ISS · Atrai investimentos',
  },
  {
    id: 'recuperacao_espacos',
    title: 'Recuperação de Espaços Públicos',
    category: 'urbanismo',
    cost: 150000,
    monthlyCost: 4000,
    implementationDays: 12,
    minCouncilSupport: 40,
    description:
      'Requalifica praças, quadras e áreas degradadas, combatendo a influência de mercados ilícitos.',
    effectsSummary: '+9 Segurança · +10 Qualidade de vida · +8 Valorização imobiliária',
  },
  {
    id: 'prevencao_saude_mental',
    title: 'Rede de Acolhimento e Prevenção',
    category: 'social',
    cost: 140000,
    monthlyCost: 7500,
    implementationDays: 14,
    minCouncilSupport: 40,
    description:
      'Equipes multidisciplinares de saúde e assistência social para tratamento e reinserção profissional.',
    effectsSummary: '+10 Saúde · +8 Segurança social · -8 Desigualdade',
  },
  {
    id: 'transporte_integrado',
    title: 'Bilhete Único e Corredores Rápidos',
    category: 'urbanismo',
    cost: 260000,
    monthlyCost: 8500,
    implementationDays: 16,
    minCouncilSupport: 50,
    description:
      'Integra linhas municipais de ônibus com tarifa social e reduz congestionamentos nos horários de pico.',
    effectsSummary: '+16 Mobilidade urbana · +8 Felicidade · +5 Empregos acessíveis',
  },
];

export const INITIAL_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_million_profit',
    title: 'Primeiro Milhão em Caixa',
    description: 'Acumule R$ 6.000.000 no tesouro municipal.',
    unlocked: false,
  },
  {
    id: 'sustainable_city',
    title: 'Cidade Sustentável',
    description: 'Mantenha poluição abaixo de 20% com mais de 250 habitantes.',
    unlocked: false,
  },
  {
    id: 'industrial_pole',
    title: 'Polo Industrial',
    description: 'Possua 4 ou mais empreendimentos industriais ativos.',
    unlocked: false,
  },
  {
    id: 'education_excellence',
    title: 'Excelência em Educação',
    description: 'Alcance índice de educação municipal acima de 75%.',
    unlocked: false,
  },
  {
    id: 'high_qol',
    title: 'Alta Qualidade de Vida',
    description: 'Atinja qualidade de vida superior a 78%.',
    unlocked: false,
  },
  {
    id: 'fiscal_balance',
    title: 'Equilíbrio Fiscal',
    description: 'Feche o mês com saldo positivo e dívida zerada.',
    unlocked: false,
  },
  {
    id: 'reelection',
    title: 'Mandato Renovado',
    description: 'Vença uma eleição municipal e conquiste a reeleição.',
    unlocked: false,
  },
  {
    id: 'economic_recovery',
    title: 'Recuperação Econômica',
    description: 'Recupere a popularidade acima de 65% após enfrentar crise abaixo de 45%.',
    unlocked: false,
  },
];

export const EVENT_TEMPLATES: Omit<ActiveGameEvent, 'id'>[] = [
  {
    title: 'Nova Indústria Interessa-se pelo Município',
    category: 'economy',
    isPositive: true,
    description:
      'Um grupo empresarial do setor de manufatura avalia instalar uma unidade na cidade, prometendo novos empregos e arrecadação de ISS.',
    choices: [
      {
        id: 'incentive',
        label: 'Conceder isenção parcial e terreno (R$ 120 mil)',
        cost: 120000,
        description: 'Atrai a empresa rapidamente e fortalece a geração de vagas locais.',
        treasuryDelta: -120000,
        popularityDelta: 6,
        councilSupportDelta: 5,
        newsHeadline: 'Prefeitura fecha acordo estratégico para atrair nova unidade industrial.',
      },
      {
        id: 'standard',
        label: 'Exigir contrapartida ambiental integral',
        cost: 0,
        description: 'Preserva o equilíbrio fiscal e ambiental, com adesão mais lenta.',
        popularityDelta: 2,
        councilSupportDelta: 3,
        healthDelta: 2,
        newsHeadline: 'Município impõe regras ambientais rígidas em negociação com investidores.',
      },
    ],
  },
  {
    title: 'Enchente Sazonal em Bairros Baixos',
    category: 'disaster',
    isPositive: false,
    description:
      'Chuvas intensas sobrecarregaram a drenagem urbana, afetando vias e residências e exigindo resposta imediata da Defesa Civil.',
    choices: [
      {
        id: 'emergency_aid',
        label: 'Ação emergencial e obras de drenagem (R$ 180 mil)',
        cost: 180000,
        description: 'Mitiga danos rapidamente e acolhe famílias atingidas.',
        treasuryDelta: -180000,
        popularityDelta: 4,
        healthDelta: 3,
        councilSupportDelta: 4,
        newsHeadline: 'Prefeitura mobiliza Defesa Civil e investe R$ 180 mil após fortes chuvas.',
      },
      {
        id: 'minimal_response',
        label: 'Operação básica com recursos atuais (R$ 45 mil)',
        cost: 45000,
        description: 'Contém gastos imediatos, mas gera desgaste popular e danos estruturais.',
        treasuryDelta: -45000,
        popularityDelta: -8,
        healthDelta: -5,
        councilSupportDelta: -5,
        newsHeadline: 'Moradores cobram soluções após alagamentos atingirem ruas da cidade.',
      },
    ],
  },
  {
    title: 'Movimento por Moradia Ocupa Terreno Urbano',
    category: 'housing',
    isPositive: false,
    description:
      'Representantes comunitários ocuparam uma área ociosa reivindicando habitação popular e regularização diante da alta dos aluguéis.',
    choices: [
      {
        id: 'mediate',
        label: 'Abrir mesa de mediação e regularizar (R$ 140 mil)',
        cost: 140000,
        description: 'Respeita o devido processo legal, acalma tensões e reduz o déficit.',
        treasuryDelta: -140000,
        popularityDelta: 5,
        housingBonus: 12,
        resolveConflicts: true,
        councilSupportDelta: -2,
        newsHeadline: 'Prefeitura firma termo de mediação para regularização fundiária pacífica.',
      },
      {
        id: 'judicial',
        label: 'Encaminhar disputa ao Judiciário',
        cost: 30000,
        description: 'Segue rito jurídico formal, mantendo a tensão social até decisão judicial.',
        treasuryDelta: -30000,
        popularityDelta: -4,
        councilSupportDelta: 4,
        newsHeadline: 'Conflito fundiário é encaminhado às instituições jurídicas competentes.',
      },
    ],
  },
  {
    title: 'Pressão em Segurança e Mercados Ilícitos',
    category: 'security',
    isPositive: false,
    description:
      'Relatórios indicam aumento de furtos e atuação de grupos criminosos em áreas pouco iluminadas e com baixa presença de serviços públicos.',
    choices: [
      {
        id: 'integrated_policy',
        label: 'Operação integrada + assistência social (R$ 160 mil)',
        cost: 160000,
        description: 'Combina cooperação estadual, iluminação e prevenção social.',
        treasuryDelta: -160000,
        safetyDelta: 10,
        healthDelta: 3,
        popularityDelta: 5,
        newsHeadline: 'Plano integrado de segurança e prevenção reduz ocorrências nos bairros.',
      },
      {
        id: 'patrol_only',
        label: 'Reforçar apenas patrulhamento ostensivo (R$ 80 mil)',
        cost: 80000,
        description: 'Efeito imediato moderado, sem atacar causas sociais.',
        treasuryDelta: -80000,
        safetyDelta: 5,
        popularityDelta: 1,
        newsHeadline: 'Guarda municipal amplia rondas preventivas em regiões comerciais.',
      },
    ],
  },
  {
    title: 'Denúncia de Irregularidade em Licitação',
    category: 'politics',
    isPositive: false,
    description:
      'A imprensa local Cidade News repercutiu questionamentos da oposição sobre contratos de manutenção urbana. A Câmara acompanha o caso.',
    choices: [
      {
        id: 'audit',
        label: 'Instaurar auditoria transparente e suspender contrato (R$ 60 mil)',
        cost: 60000,
        description: 'Reduz risco de impeachment e fortalece credibilidade institucional.',
        treasuryDelta: -60000,
        popularityDelta: 3,
        councilSupportDelta: 6,
        scandalDelta: -25,
        newsHeadline: 'Prefeitura abre auditoria independente e divulga contratos na íntegra.',
      },
      {
        id: 'defend',
        label: 'Manter contrato e responder formalmente à Câmara',
        cost: 0,
        description: 'Evita custo imediato, mas amplia desconfiança da oposição.',
        popularityDelta: -6,
        councilSupportDelta: -10,
        scandalDelta: 18,
        newsHeadline: 'Oposição cobra explicações na Câmara sobre contratos administrativos.',
      },
    ],
  },
  {
    title: 'Festival Cultural e Turismo Regional',
    category: 'economy',
    isPositive: true,
    description:
      'Organizadores propõem um festival gastronômico e cultural que pode aquecer restaurantes, padarias e o comércio local.',
    choices: [
      {
        id: 'sponsor',
        label: 'Patrocinar infraestrutura do evento (R$ 75 mil)',
        cost: 75000,
        description: 'Gera retorno econômico forte e eleva a alegria dos moradores.',
        treasuryDelta: 45000, // net after boost
        popularityDelta: 7,
        councilSupportDelta: 4,
        newsHeadline: 'Festival municipal lota praças e impulsiona comércio local.',
      },
      {
        id: 'permit_only',
        label: 'Apenas autorizar uso das praças públicas',
        cost: 0,
        description: 'Apoio neutro sem custo aos cofres públicos.',
        treasuryDelta: 25000,
        popularityDelta: 3,
        newsHeadline: 'Evento cultural comunitário movimenta o fim de semana da cidade.',
      },
    ],
  },
  {
    title: 'Surto Sazonal de Virose na Rede Pública',
    category: 'health',
    isPositive: false,
    description:
      'Postos de saúde registram fila acima da média. Médicos recomendam reforço de insumos e campanha preventiva.',
    choices: [
      {
        id: 'vaccine_campaign',
        label: 'Mutirão de saúde e compra de insumos (R$ 130 mil)',
        cost: 130000,
        description: 'Controla o surto com rapidez e protege a produtividade.',
        treasuryDelta: -130000,
        healthDelta: 12,
        popularityDelta: 5,
        newsHeadline: 'Mutirão municipal amplia atendimentos e contém avanço de virose.',
      },
      {
        id: 'triage',
        label: 'Reorganizar escalas sem verba extra',
        cost: 0,
        description: 'Economiza no curto prazo, mas aumenta insatisfação nas filas.',
        healthDelta: -8,
        popularityDelta: -7,
        newsHeadline: 'Unidades de saúde operam com sobrecarga durante aumento de casos.',
      },
    ],
  },
  {
    title: 'Greve no Transporte Coletivo',
    category: 'politics',
    isPositive: false,
    description:
      'Motoristas cobram reajuste salarial e melhores condições das vias. A paralisação parcial afeta trabalhadores e comércio.',
    choices: [
      {
        id: 'negotiate_deal',
        label: 'Mediar acordo e subsidiar passagem (R$ 110 mil)',
        cost: 110000,
        description: 'Normaliza o trânsito rapidamente e preserva empregos.',
        treasuryDelta: -110000,
        popularityDelta: 4,
        councilSupportDelta: 3,
        newsHeadline: 'Acordo mediado pela Prefeitura restabelece circulação do transporte.',
      },
      {
        id: 'stand_firm',
        label: 'Recusar subsídio e manter tarifa congelada',
        cost: 0,
        description: 'Preserva o caixa municipal, mas prolonga transtornos na mobilidade.',
        popularityDelta: -6,
        councilSupportDelta: -4,
        newsHeadline: 'Impasse no transporte coletivo gera atrasos nos corredores da cidade.',
      },
    ],
  },
];

export const FIRST_NAMES = [
  'Ana', 'Bruno', 'Carla', 'Daniel', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique',
  'Isabela', 'João', 'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Olívia', 'Paulo',
  'Rafael', 'Sofia', 'Thiago', 'Vitória', 'Mateus', 'Beatriz', 'Gustavo', 'Larissa',
  'Pedro', 'Camila', 'Rodrigo', 'Fernanda', 'André', 'Juliana', 'Vinícius', 'Patrícia',
];

export const LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Souza', 'Pereira', 'Costa', 'Rodrigues', 'Almeida',
  'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins', 'Rocha',
  'Ribeiro', 'Alves', 'Monteiro', 'Mendes', 'Barros', 'Freitas', 'Barbosa', 'Cardoso',
];

export const PROFESSIONS = [
  { title: 'Comerciante', baseIncome: 3400 },
  { title: 'Professor(a)', baseIncome: 4100 },
  { title: 'Técnico(a) Industrial', baseIncome: 4300 },
  { title: 'Enfermeiro(a)', baseIncome: 4600 },
  { title: 'Padeiro(a)', baseIncome: 2600 },
  { title: 'Motorista', baseIncome: 3100 },
  { title: 'Engenheiro(a)', baseIncome: 7800 },
  { title: 'Estudante', baseIncome: 950 },
  { title: 'Operário(a)', baseIncome: 2500 },
  { title: 'Servidor(a) Público(a)', baseIncome: 4900 },
  { title: 'Empreendedor(a)', baseIncome: 6200 },
  { title: 'Autônomo(a)', baseIncome: 2900 },
];

export const PRIVATE_OWNERS = [
  'Construtora Horizonte',
  'Grupo Alvorada Imóveis',
  'Incorporadora Brasil Sul',
  'Cooperativa Habitacional Vida',
  'Família Mendes',
  'Investimentos Bandeirantes',
  'Patrimônio Nova Era',
  'Comércio & Cia Ltda.',
];
