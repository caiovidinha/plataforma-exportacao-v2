import type { Locale } from '@/lib/i18n-core'

export interface Cap {
  title: string
  text: string
}
type Tri<T> = Record<Locale, T>
const c = (pt: [string, string], en: [string, string], es: [string, string]): Tri<Cap> => ({
  pt: { title: pt[0], text: pt[1] },
  en: { title: en[0], text: en[1] },
  es: { title: es[0], text: es[1] },
})

/** Roteiro narrado do modo demonstração (o que aparece no balão de cada passo). */
export const CAPTIONS = {
  intro: c(
    ['Bem-vindo à Amazon Trade', 'Em poucos minutos você vai ver uma exportação de castanha-do-brasil do começo ao fim: o importador compra, o contrato é assinado, a nota fiscal é emitida e os parceiros cuidam de cada etapa até o pagamento.'],
    ['Welcome to Amazon Trade', "In a few minutes you'll see a Brazil nut export from start to finish: the importer buys, the contract is signed, the invoice is issued and partners handle every stage through to payment."],
    ['Bienvenido a Amazon Trade', 'En pocos minutos verás una exportación de castaña de Brasil de principio a fin: el importador compra, se firma el contrato, se emite la factura y los socios se encargan de cada etapa hasta el pago.'],
  ),
  catalog: c(
    ['Catálogo de exportadores verificados', 'O importador só vê produtos de exportadores com cadastro aprovado, com preço, lote mínimo e disponibilidade.'],
    ['Catalogue of verified exporters', 'Importers only see products from exporters with an approved registration, with price, minimum order and availability.'],
    ['Catálogo de exportadores verificados', 'El importador solo ve productos de exportadores con registro aprobado, con precio, pedido mínimo y disponibilidad.'],
  ),
  product: c(
    ['Ficha técnica completa', 'Cada produto traz especificações, tolerância de aflatoxina por país, certificações e exigências legais do destino.'],
    ['Full technical sheet', "Each product includes specifications, aflatoxin tolerance by country, certifications and the destination's legal requirements."],
    ['Ficha técnica completa', 'Cada producto incluye especificaciones, tolerancia de aflatoxina por país, certificaciones y requisitos legales del destino.'],
  ),
  simulate: c(
    ['Simulação do custo total', 'O importador informa quantidade, porto de destino e Incoterm. Aqui: 20 toneladas para Hamburgo, em CIF.'],
    ['Total landed cost quote', 'The importer enters quantity, destination port and Incoterm. Here: 20 tonnes to Hamburg, CIF.'],
    ['Simulación del costo total', 'El importador indica cantidad, puerto de destino e Incoterm. Aquí: 20 toneladas a Hamburgo, en CIF.'],
  ),
  breakdown: c(
    ['Cada custo, linha por linha', 'Produto, frete terrestre, despacho, frete marítimo, seguro e câmbio aparecem separados, de acordo com o Incoterm escolhido.'],
    ['Every cost, line by line', 'Product, land freight, customs, ocean freight, insurance and FX are shown separately, according to the chosen Incoterm.'],
    ['Cada costo, línea por línea', 'Producto, flete terrestre, despacho, flete marítimo, seguro y cambio aparecen por separado, según el Incoterm elegido.'],
  ),
  order: c(
    ['Da simulação ao pedido', 'Com um clique a simulação vira pedido: os termos ficam congelados e o contrato é gerado para as duas partes.'],
    ['From quote to order', 'One click turns the quote into an order: the terms are locked and the contract is generated for both parties.'],
    ['De la simulación al pedido', 'Con un clic la simulación se convierte en pedido: los términos quedan fijados y se genera el contrato para ambas partes.'],
  ),
  awaiting: c(
    ['Aguardando o exportador', 'O pedido vai direto para o exportador confirmar. O importador acompanha o status por aqui.'],
    ['Waiting for the exporter', 'The order goes straight to the exporter for confirmation. The importer follows its status here.'],
    ['Esperando al exportador', 'El pedido va directo al exportador para su confirmación. El importador sigue su estado aquí.'],
  ),
  exporterOrder: c(
    ['O exportador recebe o pedido', 'Quantidade, rota, Incoterm e o detalhamento completo de custos, tudo em um só lugar.'],
    ['The exporter receives the order', 'Quantity, route, Incoterm and the full cost breakdown, all in one place.'],
    ['El exportador recibe el pedido', 'Cantidad, ruta, Incoterm y el detalle completo de costos, todo en un solo lugar.'],
  ),
  accept: c(
    ['Aceite do pedido', 'Ao aceitar, o contrato fica assinado pelas duas partes e o embarque é criado na hora.'],
    ['Accepting the order', 'On acceptance the contract is signed by both parties and the shipment is created instantly.'],
    ['Aceptación del pedido', 'Al aceptar, el contrato queda firmado por ambas partes y el embarque se crea al instante.'],
  ),
  stages: c(
    ['Cinco etapas, do negócio ao pagamento', 'Negócio, mercadoria pronta, mercadoria no porto, mercadoria liberada e pagamento. Cada etapa tem suas tarefas e responsáveis.'],
    ['Five stages, from deal to payment', 'Deal, cargo ready, cargo at port, cargo released and payment. Each stage has its own tasks and owners.'],
    ['Cinco etapas, del negocio al pago', 'Negocio, mercancía lista, mercancía en el puerto, mercancía liberada y pago. Cada etapa tiene sus tareas y responsables.'],
  ),
  partners: c(
    ['Os parceiros entram em ação', 'A plataforma aciona seguradora, câmbio, despachante e transportadoras. Cada um conclui sua parte e o embarque avança sozinho.'],
    ['Partners get to work', 'The platform engages the insurer, FX broker, customs broker and carriers. Each completes its part and the shipment moves on by itself.'],
    ['Los socios entran en acción', 'La plataforma activa a la aseguradora, el cambio, el agente de aduanas y los transportistas. Cada uno completa su parte y el embarque avanza solo.'],
  ),
  booking: c(
    ['Navio reservado', 'A transportadora marítima confirmou a reserva: o rastreio já mostra o navio e a previsão de chegada.'],
    ['Vessel booked', 'The ocean carrier confirmed the booking: tracking already shows the vessel and the estimated arrival.'],
    ['Buque reservado', 'La naviera confirmó la reserva: el seguimiento ya muestra el buque y la llegada prevista.'],
  ),
  contract: c(
    ['Contrato assinado pelas duas partes', 'O contrato de compra e venda internacional é gerado com os termos do pedido, e o aceite de cada parte fica registrado com data, hora e o hash dos termos.'],
    ['Contract signed by both parties', "The international sale contract is generated from the order terms, and each party's acceptance is recorded with date, time and a hash of the terms."],
    ['Contrato firmado por ambas partes', 'El contrato de compraventa internacional se genera con los términos del pedido, y la aceptación de cada parte queda registrada con fecha, hora y el hash de los términos.'],
  ),
  contractPdf: c(
    ['O contrato em PDF', 'Partes, produto, quantidade, preço, Incoterm, rota e condições, em português e inglês, pronto para baixar a qualquer momento.'],
    ['The contract as a PDF', 'Parties, product, quantity, price, Incoterm, route and terms, in Portuguese and English, ready to download at any time.'],
    ['El contrato en PDF', 'Partes, producto, cantidad, precio, Incoterm, ruta y condiciones, en portugués e inglés, listo para descargar en cualquier momento.'],
  ),
  invoice: c(
    ['Emissão da nota fiscal', 'Na etapa Mercadoria pronta, o exportador emite a NF-e de exportação direto do embarque, sem digitar nada de novo.'],
    ['Issuing the invoice', 'At the Cargo ready stage, the exporter issues the export NF-e right from the shipment, without retyping anything.'],
    ['Emisión de la factura', 'En la etapa Mercancía lista, el exportador emite la NF-e de exportación directo desde el embarque, sin volver a escribir nada.'],
  ),
  issueForm: c(
    ['Dados vindos do pedido', 'Emitente, destinatário no exterior, NCM, quantidade e valor saem do pedido e do cadastro. O exportador só confirma o CFOP de exportação.'],
    ['Data from the order', 'Issuer, foreign consignee, NCM, quantity and value come from the order and the registration. The exporter only confirms the export CFOP.'],
    ['Datos del pedido', 'Emisor, destinatario en el exterior, NCM, cantidad y valor salen del pedido y del registro. El exportador solo confirma el CFOP de exportación.'],
  ),
  issued: c(
    ['NF-e emitida', 'A nota fica no embarque com número, série e valor, e o PDF vai para os documentos, disponível para exportador e importador.'],
    ['NF-e issued', 'The invoice is stored in the shipment with number, series and value, and its PDF goes to the documents, available to exporter and importer.'],
    ['NF-e emitida', 'La factura queda en el embarque con número, serie y valor, y su PDF va a los documentos, disponible para exportador e importador.'],
  ),
  invoiceDone: c(
    ['Tarefa concluída', 'Com a nota emitida, o exportador conclui a tarefa fiscal e a etapa segue para a coleta da carga.'],
    ['Task completed', 'With the invoice issued, the exporter completes the fiscal task and the stage moves on to cargo pickup.'],
    ['Tarea completada', 'Con la factura emitida, el exportador completa la tarea fiscal y la etapa sigue con la recogida de la carga.'],
  ),
  pickup: c(
    ['Coleta e entrega no porto', 'A transportadora terrestre coleta a carga e entrega no terminal, e o despachante prepara os documentos de exportação.'],
    ['Pickup and delivery to port', 'The land carrier picks up the cargo and delivers it to the terminal, and the customs broker prepares the export documents.'],
    ['Recogida y entrega en el puerto', 'El transportista terrestre recoge la carga y la entrega en la terminal, y el agente de aduanas prepara los documentos de exportación.'],
  ),
  portal: c(
    ['Portal do parceiro', 'Parceiros recebem um link seguro e atualizam suas tarefas sem precisar de login. Aqui, o despachante aduaneiro.'],
    ['Partner portal', 'Partners get a secure link and update their tasks without logging in. Here, the customs broker.'],
    ['Portal del socio', 'Los socios reciben un enlace seguro y actualizan sus tareas sin iniciar sesión. Aquí, el agente de aduanas.'],
  ),
  portalDone: c(
    ['Atualizado em tempo real', 'O despachante concluiu a conferência da carga, e o embarque foi atualizado para exportador e importador no mesmo instante.'],
    ['Updated in real time', 'The customs broker completed the cargo inspection, and the shipment was updated for exporter and importer at the same moment.'],
    ['Actualizado en tiempo real', 'El agente de aduanas completó la revisión de la carga y el embarque se actualizó para exportador e importador en el mismo instante.'],
  ),
  port: c(
    ['Mercadoria no porto', 'Fiscalização do MAPA, laudo de aflatoxina, certificado fitossanitário e DU-E. Cada documento chega direto no embarque.'],
    ['Cargo at port', 'MAPA inspection, aflatoxin lab report, phytosanitary certificate and export declaration. Each document lands right in the shipment.'],
    ['Mercancía en el puerto', 'Inspección del MAPA, informe de aflatoxina, certificado fitosanitario y DU-E. Cada documento llega directo al embarque.'],
  ),
  docs: c(
    ['Documentos organizados', 'Apólice, romaneio, laudo, certificado e DU-E ficam disponíveis para download, com a origem de cada um.'],
    ['Documents in order', 'Policy, packing list, lab report, certificate and DU-E are ready to download, each with its source.'],
    ['Documentos organizados', 'Póliza, lista de empaque, informe, certificado y DU-E quedan disponibles para descargar, con el origen de cada uno.'],
  ),
  loaded: c(
    ['Carga embarcada', 'Contêiner a bordo e BL emitido: o navio está a caminho de Hamburgo.'],
    ['Cargo loaded', 'Container on board and Bill of Lading issued: the vessel is on its way to Hamburg.'],
    ['Carga embarcada', 'Contenedor a bordo y BL emitido: el buque va rumbo a Hamburgo.'],
  ),
  follow: c(
    ['O importador acompanha tudo', 'Do outro lado, o importador vê as mesmas etapas, o navio e os documentos, sem precisar pedir atualização a ninguém.'],
    ['The importer sees everything', 'On the other side, the importer sees the same stages, the vessel and the documents, without having to chase anyone for updates.'],
    ['El importador lo sigue todo', 'Del otro lado, el importador ve las mismas etapas, el buque y los documentos, sin tener que pedir actualizaciones a nadie.'],
  ),
  payment: c(
    ['Pagamento confirmado', 'O câmbio confirma o recebimento e o embarque é concluído. Exportação encerrada de ponta a ponta.'],
    ['Payment confirmed', 'The FX broker confirms receipt and the shipment is completed. The export is closed end to end.'],
    ['Pago confirmado', 'El cambio confirma la recepción y el embarque se concluye. Exportación cerrada de punta a punta.'],
  ),
  code: c(
    ['Acompanhe pelo app', 'Exportador e importador acompanham cada embarque pelo app Amazon Trade, no celular, com o mesmo login da plataforma.'],
    ['Follow it on the app', 'Exporters and importers follow every shipment on the Amazon Trade mobile app, with the same login as the platform.'],
    ['Sígalo en la app', 'Exportador e importador siguen cada embarque en la app Amazon Trade, en el móvil, con el mismo acceso de la plataforma.'],
  ),
} satisfies Record<string, Tri<Cap>>

export type CaptionKey = keyof typeof CAPTIONS

export const CHAPTERS: Tri<string[]> = {
  pt: ['Catálogo', 'Simulação', 'Pedido', 'Contrato', 'Parceiros', 'Nota fiscal', 'Portal do parceiro', 'Porto e embarque', 'Acompanhamento', 'Pagamento'],
  en: ['Catalogue', 'Quote', 'Order', 'Contract', 'Partners', 'Invoice', 'Partner portal', 'Port and loading', 'Tracking', 'Payment'],
  es: ['Catálogo', 'Simulación', 'Pedido', 'Contrato', 'Socios', 'Factura', 'Portal del socio', 'Puerto y embarque', 'Seguimiento', 'Pago'],
}

export const UI: Tri<Record<string, string>> = {
  pt: {
    launch: 'Ver demonstração',
    pickTitle: 'Modo demonstração',
    pickText: 'A plataforma vai se usar sozinha, com uma explicação em cada passo. Leva cerca de 4 minutos e você pode pausar ou sair quando quiser.',
    pickLang: 'Escolha o idioma',
    start: 'Começar',
    cancel: 'Cancelar',
    step: 'Etapa {n} de {total}',
    pause: 'Pausar',
    resume: 'Continuar',
    exit: 'Sair',
    faster: 'Mais rápido',
    view: 'Visão do',
    importer: 'Importador',
    exporter: 'Exportadora',
    broker: 'Despachante aduaneiro · parceiro',
    preparing: 'Preparando a demonstração…',
    endTitle: 'Fim da demonstração',
    endText: 'Você viu uma exportação completa: catálogo, simulação, pedido, contrato, nota fiscal, parceiros, documentos, pagamento e rastreio.',
    again: 'Ver de novo',
    explore: 'Explorar a plataforma',
    errorTitle: 'A demonstração parou',
    errorText: 'Algo não respondeu como esperado. Você pode tentar de novo.',
  },
  en: {
    launch: 'Watch demo',
    pickTitle: 'Demo mode',
    pickText: 'The platform will run by itself, with an explanation at every step. It takes about 4 minutes and you can pause or leave at any time.',
    pickLang: 'Choose the language',
    start: 'Start',
    cancel: 'Cancel',
    step: 'Step {n} of {total}',
    pause: 'Pause',
    resume: 'Resume',
    exit: 'Exit',
    faster: 'Faster',
    view: 'View of the',
    importer: 'Importer',
    exporter: 'Exporter',
    broker: 'Customs broker · partner',
    preparing: 'Preparing the demo…',
    endTitle: 'End of the demo',
    endText: "You've seen a complete export: catalogue, quote, order, contract, invoice, partners, documents, payment and tracking.",
    again: 'Watch again',
    explore: 'Explore the platform',
    errorTitle: 'The demo stopped',
    errorText: "Something didn't respond as expected. You can try again.",
  },
  es: {
    launch: 'Ver demostración',
    pickTitle: 'Modo demostración',
    pickText: 'La plataforma se usará sola, con una explicación en cada paso. Dura unos 4 minutos y puedes pausar o salir cuando quieras.',
    pickLang: 'Elige el idioma',
    start: 'Comenzar',
    cancel: 'Cancelar',
    step: 'Paso {n} de {total}',
    pause: 'Pausar',
    resume: 'Continuar',
    exit: 'Salir',
    faster: 'Más rápido',
    view: 'Vista del',
    importer: 'Importador',
    exporter: 'Exportadora',
    broker: 'Agente de aduanas · socio',
    preparing: 'Preparando la demostración…',
    endTitle: 'Fin de la demostración',
    endText: 'Has visto una exportación completa: catálogo, simulación, pedido, contrato, factura, socios, documentos, pago y seguimiento.',
    again: 'Ver de nuevo',
    explore: 'Explorar la plataforma',
    errorTitle: 'La demostración se detuvo',
    errorText: 'Algo no respondió como se esperaba. Puedes intentarlo de nuevo.',
  },
}
