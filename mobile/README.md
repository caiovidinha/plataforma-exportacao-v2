# Amazon Trade — app de rastreio (iOS e Android)

App **só de acompanhamento** da exportação, com as mesmas etapas da plataforma
(Negócio → Mercadoria pronta → Mercadoria no porto → Mercadoria liberada → Pagamento).

- **Com o código de rastreio** (`AT-XXXX-XXXX`, aparece na página do embarque no site): qualquer pessoa vê
  etapas, tarefas concluídas, navio (ETD/ETA, contêiner, BL) e histórico — **sem valores, empresas nem documentos**.
  Os códigos rastreados ficam salvos na tela inicial.
- **Com login** (mesma conta do site, exportador ou importador): todos os embarques da empresa, com
  exportador/importador e **documentos** (o PDF abre por um link assinado de 5 minutos).
- Português, inglês e espanhol (segue o idioma do aparelho; dá para trocar na tela inicial).
- Atualiza sozinho a cada minuto e ao puxar a tela.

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

`npm run web` abre a mesma interface no navegador (só para desenvolvimento).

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
  index.tsx         início: digitar código, embarques salvos, entrar
  track/[code].tsx  rastreio público por código
  login.tsx         login (tokens; o refresh token fica no Keychain/Keystore)
  shipments/        meus embarques e detalhe com documentos
src/components/     TrackingView (cabeçalho, navio, etapas, documentos, histórico) e UI
src/lib/            API + sessão, i18n, armazenamento seguro, tema
scripts/icons.mjs   gera os ícones a partir do símbolo do site
```

API usada: `GET /public/track/:code`, `POST /auth/token`, `/auth/token/refresh`, `/auth/token/revoke`,
`GET /track/mine`, `GET /track/shipments/:id`, `POST /track/shipments/:id/documents/:docId/link`.
