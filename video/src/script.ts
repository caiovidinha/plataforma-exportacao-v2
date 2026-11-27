/**
 * ROTEIRO do vídeo — única fonte de verdade (a composição e os roteiros .md saem daqui), em português e inglês.
 * Edite textos, ordem e ações à vontade. A duração das cenas de tela é a soma das ações.
 */
export type Lang = 'pt' | 'en'
export interface Text {
  pt: string
  en: string
}
const x = (pt: string, en: string): Text => ({ pt, en })

/** Ações executadas em sequência sobre as capturas (nomes em `src/shots/<idioma>.json`). Tempos em segundos. */
export type Action =
  | { do: 'wait'; s: number }
  /** rola até o destaque (ou até a posição em px) */
  | { do: 'scroll'; to: string | number; s?: number }
  /** aproxima e destaca; `to: null` volta ao enquadramento inteiro */
  | { do: 'zoom'; to: string | null; zoom?: number; s?: number }
  /** leva o cursor ao destaque, clica e troca para a captura `then` (`keep` mantém a rolagem) */
  | { do: 'click'; on: string; then: string; keep?: boolean; zoom?: number; url?: string; s?: number }
  /** troca de captura sem clique (ex.: formulário sendo preenchido) */
  | { do: 'show'; shot: string; keep?: boolean; s?: number; sound?: 'typing' }

interface Base {
  id: string
  /** Texto para a locução. */
  narration: Text
}

export type Scene =
  | (Base & { type: 'cover'; seconds: number; title: Text; highlight: Text; subtitle: Text })
  | (Base & { type: 'actors'; seconds: number; title: Text; actors: { name: Text; text: Text }[] })
  | (Base & { type: 'screen'; chapter: number; title: Text; bullets: Text[]; shot: string; url: string; actions: Action[] })
  | (Base & { type: 'path'; seconds: number; chapter: number; title: Text; stages: { name: Text; text: Text }[]; exceptions: [Text, Text, Text] })
  | (Base & { type: 'end'; seconds: number; title: Text; highlight: Text; lines: Text[]; note: Text })

export const CHAPTERS: Text[] = [x('Entrada', 'Intake'), x('Cadastro', 'Registration'), x('Exportador', 'Exporter'), x('Importador', 'Importer'), x('Pedido', 'Order'), x('Operação', 'Operations')]

export const SCENES: Scene[] = [
  {
    id: 'abertura', type: 'cover', seconds: 3.6,
    title: x('Exportação de castanha,', 'Brazil nut exports,'), highlight: x('de ponta a ponta.', 'end to end.'),
    subtitle: x('Exportadores, importadores e toda a cadeia logística em um único fluxo.', 'Exporters, importers and the whole supply chain in a single flow.'),
    narration: x('Esta é a Amazon Trade: a plataforma que conecta exportadores e importadores de castanha-do-brasil.', 'This is Amazon Trade: the platform connecting Brazil nut exporters and importers.'),
  },
  {
    id: 'atores', type: 'actors', seconds: 4.6,
    title: x('Uma plataforma, quatro lados', 'One platform, four sides'),
    actors: [
      { name: x('Exportador', 'Exporter'), text: x('Publica produtos, confirma pedidos e emite notas.', 'Lists products, confirms orders and issues invoices.') },
      { name: x('Importador', 'Importer'), text: x('Simula o custo, compra e acompanha o embarque.', 'Simulates the cost, buys and tracks the shipment.') },
      { name: x('Parceiros', 'Partners'), text: x('Despacho, frete, seguro e câmbio no mesmo fluxo.', 'Customs, freight, insurance and FX in the same flow.') },
      { name: x('Equipe Trade', 'Trade team'), text: x('Compliance, operação e suporte em cada etapa.', 'Compliance, operations and support at every step.') },
    ],
    narration: x('Quem exporta, quem importa, os parceiros e a nossa equipe trabalham sobre a mesma informação.', 'Sellers, buyers, partners and our team work on the same information.'),
  },
  {
    id: 'pre-cadastro', type: 'screen', chapter: 0, shot: 'pre0', url: '/pre-cadastro',
    title: x('Pré-cadastro do importador', 'Importer pre-registration'),
    bullets: [x('Formulário público, em três idiomas', 'Public form, in three languages'), x('Empresa, contato e interesse de compra', 'Company, contact and purchasing interest'), x('Consentimento de dados (LGPD / GDPR)', 'Data consent (LGPD / GDPR)')],
    actions: [
      { do: 'wait', s: 0.5 },
      { do: 'zoom', to: 'company', zoom: 1.5, s: 0.7 },
      { do: 'show', shot: 'pre1', s: 0.9, sound: 'typing' },
      { do: 'scroll', to: 'chip', s: 0.8 },
      { do: 'click', on: 'chip', then: 'pre2', keep: true, s: 1.1 },
      { do: 'scroll', to: 'submit', s: 0.7 },
      { do: 'click', on: 'submit', then: 'pre3', s: 1.6 },
    ],
    narration: x('Tudo começa pelo pré-cadastro: o importador conta quem é e o que quer comprar, sem login.', 'It starts with pre-registration: importers tell us who they are and what they want, no login needed.'),
  },
  {
    id: 'convite', type: 'screen', chapter: 0, shot: 'leads0', url: '/admin/importers',
    title: x('Triagem e convite', 'Triage and invitation'),
    bullets: [x('O interessado chega na hora ao backoffice', 'New leads reach the back office instantly'), x('Filtros, anotações e exportação em CSV', 'Filters, notes and CSV export'), x('Um clique cria a empresa e envia o convite', 'One click creates the company and invites them')],
    actions: [
      { do: 'wait', s: 0.5 },
      { do: 'zoom', to: 'row', zoom: 1.3, s: 0.8 },
      { do: 'click', on: 'row', then: 'lead1', s: 1.3 },
      { do: 'wait', s: 0.5 },
      { do: 'click', on: 'invite', then: 'lead2', s: 1.2 },
      { do: 'click', on: 'confirm', then: 'leads1', s: 1.1 },
      { do: 'zoom', to: 'row', zoom: 1.35, s: 1.4 },
    ],
    narration: x('A equipe analisa e, com um clique, o interessado vira empresa cadastrada com convite de acesso.', 'The team reviews it and, in one click, the lead becomes a registered company with an access invitation.'),
  },
  {
    id: 'cadastro', type: 'screen', chapter: 1, shot: 'onb0', url: '/exporter/onboarding',
    title: x('Cadastro guiado e completo', 'Guided, complete registration'),
    bullets: [x('Uma etapa por assunto, salva a qualquer momento', 'One step per topic, saved at any time'), x('Documentos exigidos pelos parceiros', 'Documents required by partners'), x('Progresso visível até o envio', 'Visible progress until submission')],
    actions: [
      { do: 'wait', s: 0.3 },
      { do: 'zoom', to: 'stepper', zoom: 1.45, s: 1.2 },
      { do: 'click', on: 'docs', then: 'onb1', s: 1.2 },
      { do: 'scroll', to: 900, s: 1.5 },
      { do: 'wait', s: 0.4 },
    ],
    narration: x('Um cadastro guiado reúne os dados e documentos que cada parceiro exige.', 'A guided registration gathers the data and documents each partner requires.'),
  },
  {
    id: 'compliance', type: 'screen', chapter: 1, shot: 'comp0', url: '/admin/compliance',
    title: x('Análise de compliance', 'Compliance review'),
    bullets: [x('Revisão dado a dado e documento a documento', 'Field by field, document by document'), x('Aprovar, pedir ajustes ou recusar', 'Approve, request changes or reject'), x('Só empresa aprovada negocia', 'Only approved companies trade')],
    actions: [
      { do: 'scroll', to: 700, s: 1.0 },
      { do: 'scroll', to: 0, s: 0.7 },
      { do: 'click', on: 'check', then: 'comp1', keep: true, s: 1.2 },
      { do: 'click', on: 'approve', then: 'comp2', s: 1.2 },
      { do: 'click', on: 'confirm', then: 'comp3', s: 1.1 },
      { do: 'zoom', to: 'status', zoom: 1.7, s: 1.3 },
    ],
    narration: x('O compliance revisa cada documento. Só empresas aprovadas publicam, simulam e compram.', 'Compliance reviews each document. Only approved companies list, simulate and buy.'),
  },
  {
    id: 'exportador', type: 'screen', chapter: 2, shot: 'dash', url: '/exporter',
    title: x('Painel e produtos', 'Dashboard and products'),
    bullets: [x('O que precisa de atenção, logo de cara', 'What needs attention, up front'), x('Vitrine com preço fixo e estoque', 'Storefront with fixed price and stock'), x('Ficha técnica completa por produto', 'Full technical sheet per product')],
    actions: [
      { do: 'wait', s: 0.9 },
      { do: 'click', on: 'products', then: 'prod0', url: '/exporter/products', s: 1.3 },
      { do: 'zoom', to: 'table', zoom: 1.3, s: 1.1 },
      { do: 'click', on: 'add', then: 'prod1', url: '/exporter/products/new', s: 1.1 },
      { do: 'scroll', to: 1100, s: 1.7 },
      { do: 'wait', s: 0.3 },
    ],
    narration: x('O exportador acompanha tudo pelo painel e publica produtos com ficha técnica completa.', 'Exporters follow everything on the dashboard and publish products with full technical sheets.'),
  },
  {
    id: 'compra', type: 'screen', chapter: 3, shot: 'store0', url: '/store',
    title: x('Catálogo e simulação', 'Catalog and simulation'),
    bullets: [x('Navega como em uma loja', 'Browse it like a store'), x('Custo até o porto, item por item', 'Cost to the destination port, line by line'), x('Origem de cada preço identificada', 'Every price shows its source')],
    actions: [
      { do: 'wait', s: 0.3 },
      { do: 'scroll', to: 'card', s: 0.8 },
      { do: 'click', on: 'card', then: 'sim0', url: '/store/products', s: 1.3 },
      { do: 'zoom', to: 'qty', zoom: 1.6, s: 0.8 },
      { do: 'click', on: 'run', then: 'sim1', keep: true, s: 1.2 },
      { do: 'scroll', to: 'table', s: 1.0 },
      { do: 'scroll', to: 'total', s: 0.8 },
      { do: 'zoom', to: 'total', zoom: 2, s: 1.4 },
    ],
    narration: x('O importador escolhe o produto e vê, antes de comprar, o custo completo até o porto de destino.', 'Importers pick a product and see the full landed cost before buying.'),
  },
  {
    id: 'pedido', type: 'screen', chapter: 4, shot: 'sim1', url: '/store/products',
    title: x('Do pedido ao contrato', 'From order to contract'),
    bullets: [x('Pedido direto da simulação', 'Order straight from the simulation'), x('O exportador aceita ou recusa', 'The exporter accepts or declines'), x('Contrato entre as três partes, na hora', 'Three-party contract, instantly')],
    actions: [
      { do: 'scroll', to: 'order', s: 0.8 },
      { do: 'click', on: 'order', then: 'buy0', url: '/store/orders', s: 1.2 },
      { do: 'zoom', to: 'status', zoom: 1.6, s: 1.0 },
      { do: 'show', shot: 'acc0', keep: false, s: 0.6 },
      { do: 'click', on: 'accept', then: 'acc1', url: '/exporter/orders', s: 1.3 },
      { do: 'click', on: 'confirm', then: 'acc2', s: 1.1 },
      { do: 'zoom', to: 'contract', zoom: 1.8, s: 1.4 },
    ],
    narration: x('O pedido chega ao exportador. Ao aceitar, o contrato é gerado e o embarque é aberto.', 'The order reaches the exporter. On acceptance, the contract is generated and the shipment opens.'),
  },
  {
    id: 'custos', type: 'screen', chapter: 4, shot: 'ord0', url: '/exporter/orders',
    title: x('Simulação completa', 'Full cost breakdown'),
    bullets: [x('Todas as linhas de custo do pedido', 'Every cost line of the order'), x('Estimativa de tributação do destino', 'Destination tax estimate'), x('Visível só para o exportador e a equipe', 'Visible only to the exporter and our team')],
    actions: [
      { do: 'wait', s: 0.4 },
      { do: 'click', on: 'simulation', then: 'ord1', s: 1.2 },
      { do: 'zoom', to: 'table', zoom: 1.25, s: 1.1 },
      { do: 'scroll', to: 'tax', s: 0.7 },
      { do: 'zoom', to: 'tax', zoom: 1.5, s: 1.7 },
    ],
    narration: x('O exportador vê a composição completa, com a estimativa de tributos que só ele e a equipe enxergam.', 'The exporter sees the full breakdown, including a tax estimate only they and our team can see.'),
  },
  {
    id: 'notas', type: 'screen', chapter: 4, shot: 'inv0', url: '/exporter/orders',
    title: x('Notas fiscais no pedido', 'Invoices inside the order'),
    bullets: [x('NF-e vinculada ao pedido', 'NF-e linked to the order'), x('Chave de acesso validada na hora', 'Access key validated instantly'), x('Tarefa da etapa concluída sozinha', 'Stage task completed automatically')],
    actions: [
      { do: 'wait', s: 0.3 },
      { do: 'click', on: 'add', then: 'inv1', s: 1.6 },
      { do: 'zoom', to: 'key', zoom: 1.6, s: 1.2 },
      { do: 'click', on: 'save', then: 'inv2', s: 1.1 },
      { do: 'zoom', to: 'note', zoom: 1.5, s: 1.6 },
    ],
    narration: x('A nota fiscal fica no próprio pedido: a chave de acesso é validada e a tarefa da etapa é concluída na hora.', 'Invoices live inside the order: the access key is validated and the stage task is completed instantly.'),
  },
  {
    id: 'etapas', type: 'path', chapter: 4, seconds: 5.2,
    title: x('Cinco etapas até o pagamento', 'Five stages to payment'),
    stages: [
      { name: x('Negócio', 'Deal'), text: x('Pedido e contrato', 'Order and contract') },
      { name: x('Mercadoria pronta', 'Cargo ready'), text: x('Nota e coleta', 'Invoice and pickup') },
      { name: x('No porto', 'At port'), text: x('Despacho e frete', 'Customs and freight') },
      { name: x('Liberada', 'Released'), text: x('Embarque e destino', 'Sailing and arrival') },
      { name: x('Pagamento', 'Payment'), text: x('Câmbio liquidado', 'FX settled') },
    ],
    exceptions: [x('Exceções previstas:', 'Exceptions covered:'), x('não pagamento', 'non-payment'), x('mercadoria recusada', 'rejected cargo')],
    narration: x('Todo embarque percorre cinco etapas, com responsáveis definidos e fluxos de exceção.', 'Every shipment goes through five stages, with clear owners and exception flows.'),
  },
  {
    id: 'evolucao', type: 'screen', chapter: 4, shot: 'inv2', url: '/exporter/orders',
    title: x('Evolução em tempo real', 'Live progress'),
    bullets: [x('Tarefas por etapa e por parceiro', 'Tasks by stage and partner'), x('Rastreio do navio e documentos', 'Vessel tracking and documents'), x('Linha do tempo de tudo que aconteceu', 'A timeline of everything that happened')],
    actions: [
      { do: 'click', on: 'progress', then: 'evo', s: 1.2 },
      { do: 'zoom', to: 'stepper', zoom: 1.35, s: 1.0 },
      { do: 'scroll', to: 420, s: 0.9 },
      { do: 'zoom', to: 'tracking', zoom: 1.6, s: 1.2 },
      { do: 'scroll', to: 1000, s: 1.1 },
      { do: 'scroll', to: 1600, s: 1.2 },
    ],
    narration: x('A evolução mostra o que já foi feito, o que falta, quem é o responsável e onde está o navio.', 'Progress shows what is done, what is left, who owns it and where the vessel is.'),
  },
  {
    id: 'parceiros', type: 'screen', chapter: 5, shot: 'portal0', url: '/partner',
    title: x('Parceiros no mesmo fluxo', 'Partners in the same flow'),
    bullets: [x('Despacho, frete, câmbio e seguro', 'Customs, freight, FX and insurance'), x('Cada parceiro atualiza suas tarefas', 'Each partner updates their own tasks'), x('Documentos direto no embarque', 'Documents straight to the shipment')],
    actions: [
      { do: 'wait', s: 0.4 },
      { do: 'zoom', to: 'tasks', zoom: 1.3, s: 1.2 },
      { do: 'click', on: 'done', then: 'portal1', keep: true, s: 1.3 },
      { do: 'scroll', to: 'docs', s: 0.9 },
      { do: 'zoom', to: 'docs', zoom: 1.35, s: 1.3 },
    ],
    narration: x('Despachante, transportadoras, câmbio e seguro recebem suas tarefas e atualizam cada etapa, com documentos, em tempo real.', 'Customs brokers, carriers, FX and insurance get their tasks and update every step, with documents, in real time.'),
  },
  {
    id: 'encerramento', type: 'end', seconds: 5,
    title: x('Do cadastro ao pagamento,', 'From registration to payment,'), highlight: x('em um só lugar.', 'all in one place.'),
    lines: [x('Importador: faça seu pré-cadastro', 'Importers: pre-register'), x('Exportador: crie sua conta', 'Exporters: create your account')],
    note: x('Telas da plataforma com dados ilustrativos.', 'Platform screens with illustrative data.'),
    narration: x('Amazon Trade: do cadastro ao pagamento, em um só lugar.', 'Amazon Trade: from registration to payment, all in one place.'),
  },
]
