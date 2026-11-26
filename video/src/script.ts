/**
 * ROTEIRO do vídeo — única fonte de verdade (a composição e o ROTEIRO.md saem daqui).
 * Edite textos, ordem e duração (segundos) à vontade.
 */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Focus {
  /** Quando começar, em fração da cena (0–1). */
  at: number
  /** Nome do destaque capturado (src/shots.json) ou retângulo em frações da tela. */
  mark: string | Rect
  zoom: number
}

interface Base {
  id: string
  seconds: number
  /** Texto para a locução. */
  narration: string
}

export type Scene =
  | (Base & { type: 'cover'; title: string; highlight: string; subtitle: string })
  | (Base & { type: 'actors'; title: string; actors: { name: string; text: string }[] })
  | (Base & { type: 'screen'; chapter: number; shot: string; url: string; title: string; bullets: string[]; focus: Focus[] })
  | (Base & { type: 'path'; chapter: number; title: string; stages: { name: string; text: string }[] })
  | (Base & { type: 'end'; title: string; highlight: string; lines: string[]; note: string })

export const CHAPTERS = ['Entrada', 'Cadastro', 'Exportador', 'Importador', 'Pedido', 'Operação']

export const SCENES: Scene[] = [
  {
    id: 'abertura', type: 'cover', seconds: 6.5,
    title: 'Castanha-do-Brasil', highlight: 'para o mundo.',
    subtitle: 'Exportadores, importadores e toda a cadeia logística em um único fluxo.',
    narration: 'Esta é a Amazon Trade: a plataforma que leva a castanha-do-brasil para o mundo.',
  },
  {
    id: 'atores', type: 'actors', seconds: 8.5,
    title: 'Uma plataforma, quatro lados',
    actors: [
      { name: 'Exportador', text: 'Publica produtos, confirma pedidos e emite notas.' },
      { name: 'Importador', text: 'Simula o custo, compra e acompanha o embarque.' },
      { name: 'Parceiros', text: 'Despacho, frete, seguro e câmbio no mesmo fluxo.' },
      { name: 'Equipe Trade', text: 'Compliance, operação e suporte em cada etapa.' },
    ],
    narration: 'Quem exporta, quem importa, os parceiros logísticos e a nossa equipe trabalham sobre a mesma informação.',
  },
  {
    id: 'pre-cadastro', type: 'screen', chapter: 0, seconds: 9, shot: '01-precadastro', url: '/pre-cadastro',
    title: 'Pré-cadastro do importador',
    bullets: ['Formulário público, em português, inglês ou espanhol', 'Empresa, contato e interesse de compra', 'Consentimento de dados (LGPD / GDPR)'],
    focus: [{ at: 0.4, mark: 'empresa', zoom: 1.45 }],
    narration: 'Tudo começa pelo pré-cadastro: o importador conta quem é e o que quer comprar, sem precisar de login.',
  },
  {
    id: 'triagem', type: 'screen', chapter: 0, seconds: 9, shot: '02-leads', url: '/admin/importers',
    title: 'Triagem no backoffice',
    bullets: ['Pré-cadastros por status e com busca', 'Anotações da equipe e exportação em CSV', 'Aviso automático a cada novo interessado'],
    focus: [{ at: 0.3, mark: 'filtros', zoom: 1.35 }, { at: 0.62, mark: 'tabela', zoom: 1.25 }],
    narration: 'A equipe vê os interessados em um só lugar, organiza o contato e acompanha cada status.',
  },
  {
    id: 'convite', type: 'screen', chapter: 0, seconds: 7.5, shot: '03-lead', url: '/admin/importers',
    title: 'Convite em um clique',
    bullets: ['Cria a empresa automaticamente', 'O contato define a própria senha e completa o cadastro'],
    focus: [{ at: 0.45, mark: 'convite', zoom: 1.7 }],
    narration: 'Com um clique, o interessado vira empresa cadastrada e recebe o convite de acesso.',
  },
  {
    id: 'cadastro', type: 'screen', chapter: 1, seconds: 9, shot: '04-cadastro', url: '/exporter/onboarding',
    title: 'Cadastro guiado e completo',
    bullets: ['Uma etapa por assunto, salva a qualquer momento', 'Documentos exigidos pelos parceiros', 'Barra de progresso até o envio'],
    focus: [{ at: 0.35, mark: 'etapas', zoom: 1.5 }],
    narration: 'Exportadores e importadores preenchem um cadastro guiado, com os dados e documentos que cada parceiro exige.',
  },
  {
    id: 'compliance', type: 'screen', chapter: 1, seconds: 9, shot: '05-compliance', url: '/admin/compliance',
    title: 'Análise de compliance',
    bullets: ['Revisão dado a dado e documento a documento', 'Aprovar, pedir ajustes ou recusar', 'Só empresa aprovada negocia'],
    focus: [{ at: 0.3, mark: 'documentos', zoom: 1.45 }, { at: 0.68, mark: 'decisao', zoom: 1.65 }],
    narration: 'O compliance revisa cada documento. Só empresas aprovadas publicam, simulam e compram.',
  },
  {
    id: 'painel', type: 'screen', chapter: 2, seconds: 7, shot: '06-painel-exportador', url: '/exporter',
    title: 'Painel do exportador',
    bullets: ['Pedidos aguardando resposta', 'Embarques em andamento', 'Documentos a vencer'],
    focus: [{ at: 0.4, mark: { x: 0.19, y: 0.2, w: 0.8, h: 0.17 }, zoom: 1.35 }],
    narration: 'No painel, o exportador vê de imediato o que precisa da sua atenção.',
  },
  {
    id: 'produtos', type: 'screen', chapter: 2, seconds: 7, shot: '07-produtos', url: '/exporter/products',
    title: 'Vitrine com preço fixo',
    bullets: ['Ficha técnica, fotos e condições comerciais', 'Publicar e pausar quando quiser'],
    focus: [{ at: 0.4, mark: { x: 0.19, y: 0.2, w: 0.79, h: 0.3 }, zoom: 1.35 }],
    narration: 'Os produtos vão para a vitrine com ficha técnica, estoque e preço definidos.',
  },
  {
    id: 'catalogo', type: 'screen', chapter: 3, seconds: 7, shot: '08-catalogo', url: '/store',
    title: 'Catálogo do importador',
    bullets: ['Exportadores com cadastro verificado', 'Filtros por porto de origem e incoterm'],
    focus: [{ at: 0.4, mark: { x: 0.09, y: 0.52, w: 0.82, h: 0.47 }, zoom: 1.2 }],
    narration: 'O importador navega pelo catálogo como em uma loja.',
  },
  {
    id: 'simulacao', type: 'screen', chapter: 3, seconds: 10.5, shot: '09-simulacao', url: '/store/products',
    title: 'Simulação transparente',
    bullets: ['Mercadoria, frete, seguro, câmbio e taxas', 'Origem de cada preço identificada', 'Pedido direto a partir da simulação'],
    focus: [{ at: 0.3, mark: 'tabela', zoom: 1.5 }, { at: 0.72, mark: 'total', zoom: 1.9 }],
    narration: 'Antes de comprar, ele vê o custo até o porto de destino, item por item.',
  },
  {
    id: 'pedido', type: 'screen', chapter: 4, seconds: 9, shot: '10-pedido', url: '/exporter/orders',
    title: 'Pedido confirmado, contrato gerado',
    bullets: ['Contrato em PDF entre importador, Trade e exportador', 'Aceites registrados e termos protegidos', 'Painel com quatro abas de controle'],
    focus: [{ at: 0.3, mark: 'contrato', zoom: 1.65 }, { at: 0.66, mark: 'abas', zoom: 1.55 }],
    narration: 'Quando o exportador confirma, o contrato entre as três partes é gerado e o embarque é aberto.',
  },
  {
    id: 'tributos', type: 'screen', chapter: 4, seconds: 9, shot: '11-tributos', url: '/exporter/orders',
    title: 'Simulação completa',
    bullets: ['Todas as linhas de custo do pedido', 'Estimativa de tributação do destino', 'Visível só para o exportador e a equipe'],
    focus: [{ at: 0.45, mark: 'imposto', zoom: 1.55 }],
    narration: 'O exportador acompanha a composição completa, com a estimativa de tributos que só ele e a equipe enxergam.',
  },
  {
    id: 'notas', type: 'screen', chapter: 4, seconds: 9, shot: '12-notas', url: '/exporter/orders',
    title: 'Notas fiscais no pedido',
    bullets: ['Cadastro de NF-e e faturas', 'Nota provisória (sem valor fiscal) enquanto a SEFAZ não está conectada', 'PDF guardado nos documentos'],
    focus: [{ at: 0.4, mark: 'provisoria', zoom: 1.5 }],
    narration: 'As notas ficam junto do pedido. Até a conexão com a SEFAZ, a plataforma gera uma nota provisória, sem valor fiscal.',
  },
  {
    id: 'etapas', type: 'path', chapter: 4, seconds: 10,
    title: 'Cinco etapas até o pagamento',
    stages: [
      { name: 'Negócio', text: 'Pedido e contrato' },
      { name: 'Mercadoria pronta', text: 'Nota e coleta' },
      { name: 'No porto', text: 'Despacho e frete' },
      { name: 'Liberada', text: 'Embarque e destino' },
      { name: 'Pagamento', text: 'Câmbio liquidado' },
    ],
    narration: 'Todo embarque percorre cinco etapas, com responsáveis e tarefas definidos, além dos fluxos de exceção.',
  },
  {
    id: 'evolucao', type: 'screen', chapter: 4, seconds: 9, shot: '13-evolucao', url: '/exporter/orders',
    title: 'Evolução em tempo real',
    bullets: ['Tarefas por etapa e por parceiro', 'Rastreio do navio e documentos', 'Linha do tempo de tudo que aconteceu'],
    focus: [{ at: 0.35, mark: { x: 0.19, y: 0.2, w: 0.79, h: 0.15 }, zoom: 1.4 }, { at: 0.68, mark: { x: 0.66, y: 0.37, w: 0.32, h: 0.6 }, zoom: 1.45 }],
    narration: 'A evolução do pedido mostra o que já foi feito, o que falta e quem é o responsável.',
  },
  {
    id: 'conectores', type: 'screen', chapter: 5, seconds: 9, shot: '14-conectores', url: '/admin/partners',
    title: 'Pronta para os conectores',
    bullets: ['Cada parceiro opera manual, por e-mail ou por API', 'Sem conector, nada trava', 'Ao receber a API, é só ligar'],
    focus: [{ at: 0.4, mark: 'central', zoom: 1.4 }],
    narration: 'A operação já funciona. Quando cada parceiro entregar sua API, basta ligar o conector.',
  },
  {
    id: 'precos', type: 'screen', chapter: 5, seconds: 7, shot: '15-precos', url: '/admin/pricing',
    title: 'Preço por tabela ou API',
    bullets: ['Uma chave por serviço', 'Plano B automático pela tabela'],
    focus: [{ at: 0.4, mark: { x: 0.19, y: 0.19, w: 0.8, h: 0.55 }, zoom: 1.25 }],
    narration: 'E o preço de cada serviço pode vir da tabela ou da cotação do parceiro.',
  },
  {
    id: 'encerramento', type: 'end', seconds: 8,
    title: 'Do cadastro ao pagamento,', highlight: 'em um só lugar.',
    lines: ['Importador: faça seu pré-cadastro', 'Exportador: crie sua conta'],
    note: 'Telas reais da plataforma com dados fictícios de demonstração. Parceiros exibidos são simulados.',
    narration: 'Amazon Trade: do cadastro ao pagamento, em um só lugar.',
  },
]
