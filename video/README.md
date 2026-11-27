# Apresentação em vídeo (Remotion)

Vídeo 1920×1080, em **português e inglês**, que percorre as funcionalidades do painel sobre **telas reais** da plataforma,
com rolagem, cursor, cliques e zoom — **com narração, efeitos sonoros e trilha**.

- Roteiro com as falas: [`ROTEIRO.md`](ROTEIRO.md) (PT) e [`SCRIPT.md`](SCRIPT.md) (EN) — gerados de [`src/script.ts`](src/script.ts).
- Cada cena de tela é uma lista de ações (`wait`, `scroll`, `zoom`, `click`, `show`). A duração é a soma delas ou,
  se a fala for mais longa, as ações são alongadas até caber a narração ([`src/durations.ts`](src/durations.ts)).
- Projeto isolado (não é um workspace), para não pesar no build de produção.

```bash
cd video
npm install
npm run capture   # 1ª vez: gera as telas em public/shots (ficam fora do git; veja "Atualizar as telas")
npm run sound     # 1ª vez: sintetiza a trilha e os efeitos em public/audio
npm run narrate   # 1ª vez: prepara a narração (do cache; só chama o ElevenLabs para falas novas ou alteradas)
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

## Áudio
- **Narração** — ElevenLabs, modelo `eleven_multilingual_v2`. Vozes: "Paulo" (PT, sotaque brasileiro) e "Eric" (EN);
  troque com `ELEVENLABS_VOICE_PT` / `ELEVENLABS_VOICE_EN` (`npm run narrate:voices` lista as da conta). A chave vem de
  `ELEVEN_LABS` (ou `ELEVENLABS_API_KEY`) no `.env` da raiz ou de `video/`. O áudio original fica em
  [`narration-cache/`](narration-cache) (versionado: re-renderizar não gasta créditos); cada fala é normalizada a
  -16 LUFS. Editou um texto em `src/script.ts`? `npm run narrate` refaz só aquela fala.
- **Trilha e efeitos** — sintetizados por [`scripts/sound.mjs`](scripts/sound.mjs) (originais, sem licença de terceiros):
  trilha calma em Ré maior que abaixa sob a voz; clique, digitação, rolagem, destaque, transição, abertura, notas das
  etapas e sino final, nos mesmos quadros das animações. Volumes em [`src/Video.tsx`](src/Video.tsx).
- Prévia sem custo: `node scripts/narrate.mjs --provider windows` usa as vozes do Windows (só para conferir tempos).

## Observações
- As telas usam dados fictícios. Os parceiros aparecem no modo **manual** (como a operação funciona hoje, sem conectores);
  `scripts/demo-prep.ts` os cria e retira os selos de amostra do banco temporário.
- Licença do Remotion: gratuita para pessoas físicas e empresas pequenas; empresas maiores precisam de licença
  (confira os termos em <https://remotion.dev/license>).
