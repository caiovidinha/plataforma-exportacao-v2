# Roteiro da apresentação — Amazon Trade

Duração: **2:31** · 1920×1080 · português. A história segue a jornada: entrada → cadastro → exportador → importador → pedido → operação.

> Gerado de `src/script.ts` (`node scripts/roteiro.mjs`). O vídeo não tem áudio: use as falas abaixo para a locução.

### 1. Castanha-do-Brasil para o mundo.

**0:00 – 0:06**

**Locução:** Esta é a Amazon Trade: a plataforma que leva a castanha-do-brasil para o mundo.

**Na tela:**
- Exportadores, importadores e toda a cadeia logística em um único fluxo.

### 2. Uma plataforma, quatro lados

**0:06 – 0:14**

**Locução:** Quem exporta, quem importa, os parceiros logísticos e a nossa equipe trabalham sobre a mesma informação.

**Na tela:**
- Exportador: Publica produtos, confirma pedidos e emite notas.
- Importador: Simula o custo, compra e acompanha o embarque.
- Parceiros: Despacho, frete, seguro e câmbio no mesmo fluxo.
- Equipe Trade: Compliance, operação e suporte em cada etapa.

### 3. Entrada · Pré-cadastro do importador

**0:14 – 0:23** · tela `/pre-cadastro`

**Locução:** Tudo começa pelo pré-cadastro: o importador conta quem é e o que quer comprar, sem precisar de login.

**Na tela:**
- Formulário público, em português, inglês ou espanhol
- Empresa, contato e interesse de compra
- Consentimento de dados (LGPD / GDPR)

### 4. Entrada · Triagem no backoffice

**0:22 – 0:31** · tela `/admin/importers`

**Locução:** A equipe vê os interessados em um só lugar, organiza o contato e acompanha cada status.

**Na tela:**
- Pré-cadastros por status e com busca
- Anotações da equipe e exportação em CSV
- Aviso automático a cada novo interessado

### 5. Entrada · Convite em um clique

**0:31 – 0:38** · tela `/admin/importers`

**Locução:** Com um clique, o interessado vira empresa cadastrada e recebe o convite de acesso.

**Na tela:**
- Cria a empresa automaticamente
- O contato define a própria senha e completa o cadastro

### 6. Cadastro · Cadastro guiado e completo

**0:38 – 0:47** · tela `/exporter/onboarding`

**Locução:** Exportadores e importadores preenchem um cadastro guiado, com os dados e documentos que cada parceiro exige.

**Na tela:**
- Uma etapa por assunto, salva a qualquer momento
- Documentos exigidos pelos parceiros
- Barra de progresso até o envio

### 7. Cadastro · Análise de compliance

**0:46 – 0:55** · tela `/admin/compliance`

**Locução:** O compliance revisa cada documento. Só empresas aprovadas publicam, simulam e compram.

**Na tela:**
- Revisão dado a dado e documento a documento
- Aprovar, pedir ajustes ou recusar
- Só empresa aprovada negocia

### 8. Exportador · Painel do exportador

**0:55 – 1:02** · tela `/exporter`

**Locução:** No painel, o exportador vê de imediato o que precisa da sua atenção.

**Na tela:**
- Pedidos aguardando resposta
- Embarques em andamento
- Documentos a vencer

### 9. Exportador · Vitrine com preço fixo

**1:01 – 1:08** · tela `/exporter/products`

**Locução:** Os produtos vão para a vitrine com ficha técnica, estoque e preço definidos.

**Na tela:**
- Ficha técnica, fotos e condições comerciais
- Publicar e pausar quando quiser

### 10. Importador · Catálogo do importador

**1:08 – 1:15** · tela `/store`

**Locução:** O importador navega pelo catálogo como em uma loja.

**Na tela:**
- Exportadores com cadastro verificado
- Filtros por porto de origem e incoterm

### 11. Importador · Simulação transparente

**1:14 – 1:25** · tela `/store/products`

**Locução:** Antes de comprar, ele vê o custo até o porto de destino, item por item.

**Na tela:**
- Mercadoria, frete, seguro, câmbio e taxas
- Origem de cada preço identificada
- Pedido direto a partir da simulação

### 12. Pedido · Pedido confirmado, contrato gerado

**1:24 – 1:33** · tela `/exporter/orders`

**Locução:** Quando o exportador confirma, o contrato entre as três partes é gerado e o embarque é aberto.

**Na tela:**
- Contrato em PDF entre importador, Trade e exportador
- Aceites registrados e termos protegidos
- Painel com quatro abas de controle

### 13. Pedido · Simulação completa

**1:33 – 1:42** · tela `/exporter/orders`

**Locução:** O exportador acompanha a composição completa, com a estimativa de tributos que só ele e a equipe enxergam.

**Na tela:**
- Todas as linhas de custo do pedido
- Estimativa de tributação do destino
- Visível só para o exportador e a equipe

### 14. Pedido · Notas fiscais no pedido

**1:41 – 1:50** · tela `/exporter/orders`

**Locução:** As notas ficam junto do pedido. Até a conexão com a SEFAZ, a plataforma gera uma nota provisória, sem valor fiscal.

**Na tela:**
- Cadastro de NF-e e faturas
- Nota provisória (sem valor fiscal) enquanto a SEFAZ não está conectada
- PDF guardado nos documentos

### 15. Pedido · Cinco etapas até o pagamento

**1:50 – 2:00**

**Locução:** Todo embarque percorre cinco etapas, com responsáveis e tarefas definidos, além dos fluxos de exceção.

**Na tela:**
- Negócio — Pedido e contrato
- Mercadoria pronta — Nota e coleta
- No porto — Despacho e frete
- Liberada — Embarque e destino
- Pagamento — Câmbio liquidado

### 16. Pedido · Evolução em tempo real

**1:59 – 2:09** · tela `/exporter/orders`

**Locução:** A evolução do pedido mostra o que já foi feito, o que falta e quem é o responsável.

**Na tela:**
- Tarefas por etapa e por parceiro
- Rastreio do navio e documentos
- Linha do tempo de tudo que aconteceu

### 17. Operação · Pronta para os conectores

**2:08 – 2:17** · tela `/admin/partners`

**Locução:** A operação já funciona. Quando cada parceiro entregar sua API, basta ligar o conector.

**Na tela:**
- Cada parceiro opera manual, por e-mail ou por API
- Sem conector, nada trava
- Ao receber a API, é só ligar

### 18. Operação · Preço por tabela ou API

**2:17 – 2:24** · tela `/admin/pricing`

**Locução:** E o preço de cada serviço pode vir da tabela ou da cotação do parceiro.

**Na tela:**
- Uma chave por serviço
- Plano B automático pela tabela

### 19. Do cadastro ao pagamento, em um só lugar.

**2:23 – 2:31**

**Locução:** Amazon Trade: do cadastro ao pagamento, em um só lugar.

**Na tela:**
- Importador: faça seu pré-cadastro
- Exportador: crie sua conta
