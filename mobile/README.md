# Amazon Trade — app de rastreio (iOS e Android)

App nativo **só de acompanhamento** da exportação, com as mesmas etapas da plataforma
(Negócio → Mercadoria pronta → Mercadoria no porto → Mercadoria liberada → Pagamento).

- **Login obrigatório**, com a mesma conta de exportador ou importador do site (contas da equipe interna não entram).
  O refresh token fica no Keychain (iOS) / Keystore (Android); se a sessão for revogada, o app volta para o login.
- **Meus embarques**: todos os embarques da empresa, com busca por código (`AT-XXXX-XXXX`), número ou produto.
- **Detalhe**: progresso, etapas com tarefas, navio (ETD/ETA, contêiner, BL), exportador/importador, **documentos**
  (o PDF abre por um link assinado de 5 minutos) e histórico.
- Português, inglês e espanhol (segue o idioma do aparelho; dá para trocar no topo).
- Atualiza sozinho a cada minuto e ao puxar a tela.
- **Demonstração** (botão "Ver demonstração" no login): entra como a exportadora de exemplo Castanhas do Xingu, com 7 embarques
  em todas as etapas. Não usa servidor nem conta e nada muda sozinho. Os dados ficam em `src/demo/data.json` (tirados da
  demonstração da plataforma; as datas são relativas ao dia em que o app é aberto) e os PDFs de exemplo em
  `apps/web/public/app-demo/` (servidos por amazontrade.com.br).
- Marca oficial: logo branca e foto do banner do site (`assets/brand/`); ícone e abertura gerados a partir delas
  por `node scripts/icons.mjs`. Se houver um ícone quadrado oficial para app, é só trocar `assets/icon.png` e os `android-icon-*`.

O código de rastreio sozinho não dá acesso a nada: a API só mostra um embarque para o exportador e o importador
do pedido (e para a equipe), sempre com login.

Feito com Expo SDK 58 + Expo Router. Pasta isolada do monorepo (como `video/`): tem o próprio `package.json`.

## Rodar no celular agora (Expo Go)

1. Instale o app **Expo Go** no celular (App Store / Google Play).
2. No PC:
   ```bash
   cd mobile
   npm install
   cp .env.example .env.local      # aponta para o staging (api-stg.amazontrade.com.br)
   npx expo start
   ```
3. Escaneie o QR code (câmera do iPhone ou o próprio Expo Go no Android). PC e celular na mesma rede.

Para testar contra a API local, use o IP do PC em `.env.local` (ex.: `EXPO_PUBLIC_API_URL=http://192.168.1.241:4200`),
nunca `localhost` (no celular, `localhost` é o próprio celular).

### Build nativo local (Android, sem Expo Go)

Com o Android Studio instalado (emulador ou celular com depuração USB):

```bash
npx expo run:android      # gera a pasta android/ (não versionada), compila e instala o app com ícone e abertura reais
```

No emulador, a API local do PC é `http://10.0.2.2:4200`.

## Publicar nas lojas (EAS)

Pré-requisitos: conta gratuita no [expo.dev](https://expo.dev), **Apple Developer Program** (US$ 99/ano) para iOS e
**Google Play Console** (US$ 25, uma vez) para Android.

```bash
npx eas-cli@latest login
npx eas-cli@latest init                      # vincula o projeto à sua conta Expo
npx eas-cli@latest build --profile preview --platform android   # APK para instalar direto (aponta para staging)
npx eas-cli@latest build --profile production --platform all    # builds de loja (apontam para produção)
npx eas-cli@latest submit --platform ios      # envia para o App Store Connect / TestFlight
npx eas-cli@latest submit --platform android  # envia para o Google Play
```

Perfis em `eas.json`: `development` e `preview` usam o staging; `production` usa `https://api.amazontrade.com.br`.
Identificador do app: `br.com.amazontrade.rastreio` (iOS e Android) — troque em `app.config.ts` antes do primeiro envio se quiser outro.

Nas lojas vão ser pedidos: política de privacidade (URL), capturas de tela, descrição e, na Apple, uma conta de
teste para a revisão (use uma conta de importador de demonstração).

## Estrutura

```
src/app/            telas (Expo Router)
  _layout.tsx       rotas protegidas: sem login só existe a tela de login
  login.tsx         entrada do app (foto e logo oficiais)
  index.tsx         meus embarques, com busca
  shipments/[id]    detalhe com documentos
src/components/     TrackingView (cabeçalho, navio, etapas, documentos, histórico) e UI
src/lib/            API + sessão, i18n, armazenamento seguro, tema
scripts/icons.mjs   gera ícone, abertura e fundo do login a partir dos arquivos oficiais da marca
```

API usada (sempre com login): `POST /auth/token`, `/auth/token/refresh`, `/auth/token/revoke`,
`GET /track/mine`, `GET /track/code/:code`, `GET /track/shipments/:id`, `POST /track/shipments/:id/documents/:docId/link`.
