# Apresentação em vídeo (Remotion)

Vídeo 1920×1080 (~2 min 30 s) que percorre as funcionalidades do painel sobre **telas reais** da plataforma.

- Roteiro com as falas: [`ROTEIRO.md`](ROTEIRO.md) — gerado de [`src/script.ts`](src/script.ts).
- Projeto isolado (não é um workspace), para não pesar no build de produção.

```bash
cd video
npm install
npm run studio    # pré-visualizar e ajustar
npm run render    # gera out/amazon-trade.mp4
node scripts/roteiro.mjs   # atualiza o ROTEIRO.md depois de editar src/script.ts
```

## Atualizar as telas
`npm run capture` sobe o build de produção com um banco temporário, cria dados fictícios e fotografa as páginas com o
Chrome instalado (`CHROME_PATH` para outro caminho). Antes, na raiz do repositório (PowerShell):

```powershell
npm run build -w @amazon-trade/api
$env:RENDER="true"; $env:API_INTERNAL_URL="http://localhost:4100"; npm run build -w @amazon-trade/web
```

## Observações
- O vídeo **não tem áudio**: grave a locução a partir do roteiro, ou adicione uma trilha com `<Audio>` do Remotion.
- As telas mostram dados de demonstração e parceiros **simulados** (rotulados como sandbox).
- Licença do Remotion: gratuita para pessoas físicas e empresas pequenas; empresas maiores precisam de licença
  (confira os termos em <https://remotion.dev/license>).
