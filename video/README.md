# Apresentação em vídeo (Remotion)

Vídeo 1920×1080, em **português e inglês**, que percorre as funcionalidades do painel sobre **telas reais** da plataforma,
com rolagem, cursor, cliques e zoom.

- Roteiro com as falas: [`ROTEIRO.md`](ROTEIRO.md) (PT) e [`SCRIPT.md`](SCRIPT.md) (EN) — gerados de [`src/script.ts`](src/script.ts).
- Cada cena de tela é uma lista de ações (`wait`, `scroll`, `zoom`, `click`, `show`); a duração é a soma delas.
- Projeto isolado (não é um workspace), para não pesar no build de produção.

```bash
cd video
npm install
npm run capture   # 1ª vez: gera as telas em public/shots (ficam fora do git; veja "Atualizar as telas")
npm run studio    # pré-visualizar e ajustar
npm run render    # gera out/amazon-trade-pt.mp4 e out/amazon-trade-en.mp4 (ou render:pt / render:en)
npm run script    # atualiza os roteiros depois de editar src/script.ts
```

## Atualizar as telas
`npm run capture` sobe o build de produção com um banco temporário (um por idioma), cria dados fictícios, executa os fluxos
clicando no Chrome instalado (`CHROME_PATH` para outro caminho) e fotografa cada estado. Antes, na raiz do repositório (PowerShell):

```powershell
npm run build -w @amazon-trade/api
$env:RENDER="true"; $env:API_INTERNAL_URL="http://localhost:4100"; npm run build -w @amazon-trade/web
```

## Observações
- O vídeo **não tem áudio**: grave a locução a partir do roteiro, ou adicione uma trilha com `<Audio>` do Remotion.
- As telas usam dados fictícios. Os parceiros aparecem no modo **manual** (como a operação funciona hoje, sem conectores);
  `scripts/demo-prep.ts` os cria e retira os selos de amostra do banco temporário.
- Licença do Remotion: gratuita para pessoas físicas e empresas pequenas; empresas maiores precisam de licença
  (confira os termos em <https://remotion.dev/license>).
