# Deploy: produção e staging (Vercel + Render + Neon)

| | Produção | Staging (demonstração) |
|---|---|---|
| Branch do git | `production` | `staging` |
| Site (Vercel) | `https://amazontrade.com.br` (+ `www.`) | `https://stg.amazontrade.com.br` |
| API (Render) | `https://api.amazontrade.com.br` · Starter + disco 5 GB | `https://api-stg.amazontrade.com.br` · grátis (dorme) |
| Banco (Neon) | banco `amazon_prod` | banco `amazon_stg` |
| Dados | limpo: só a equipe, parceiros em modo manual | contas demo, empresas aprovadas, produtos, parceiros simulados |
| E-mail | Brevo (de verdade) | só nos logs da API |

**Fluxo de trabalho:** desenvolva e envie para `staging` → confira em `stg.` → junte `staging` em `production`
(`git checkout production && git merge staging && git push`). Cada push publica o ambiente correspondente.

O navegador fala só com o site; `/api/*` é repassado pela Vercel para a API do mesmo ambiente (mesmo domínio ⇒ cookies
de sessão sem CORS). O endereço `api.` é usado diretamente para imagens, links assinados de documentos e **webhooks dos
parceiros** (`https://api.amazontrade.com.br/webhooks/{parceiro}`). Os ambientes não se misturam: bancos, segredos e
cookies são separados.

## Custos (nov/2026, confira na hora de contratar)
- **Render**: cobra por serviço. Produção no Starter (US$ 7/mês) + disco de 5 GB (US$ 1,25/mês); staging no plano grátis.
  Para o staging não dormir: troque `plan: free` por `plan: starter` no [`render.yaml`](../render.yaml) (+US$ 7/mês).
- **Neon Free**: US$ 0 (0,5 GB no total, somando os dois bancos).
- **Vercel**: o Hobby (grátis) é para uso **não comercial**; para o site da empresa o correto é o **Pro** (US$ 20/mês).

## 1. Neon: um banco para cada ambiente
No projeto do Neon → **Databases → New database**: crie `amazon_prod` e `amazon_stg` (mesmo branch, mesmo usuário).
Em **Connect**, escolha cada banco e copie a connection string (`postgresql://…/amazon_prod?sslmode=require` e
`…/amazon_stg…`). O banco antigo (`neondb`, com dados de demonstração) pode ser apagado depois que tudo estiver no ar.

## 2. Render
O Blueprint lê o `render.yaml` da branch configurada nele. **Antes** de apontá-lo para a nova configuração:

1. No serviço **amazon-trade-api** → **Environment**, ajuste e salve:
   - `DATABASE_URL` = connection string do `amazon_prod`
   - `SEED_ADMIN_EMAIL` = seu e-mail · `SEED_ADMIN_PASSWORD` = senha forte (12+ caracteres)
   - `MAIL_DRIVER` = `console` (troque para `brevo` no passo 6)
   - apague `SEED_DEMO_PASSWORD`
2. **Blueprints → (o seu) → Settings → Branch** = `production` e faça **Manual Sync**. O Render:
   - muda a API de produção para a branch `production` com o perfil de produção;
   - cria o serviço **amazon-trade-api-stg** (grátis).
3. No **amazon-trade-api-stg** → **Environment**: `DATABASE_URL` = connection string do `amazon_stg` e
   `SEED_DEMO_PASSWORD` = senha das contas de demonstração (12+). Depois **Manual Deploy → Deploy latest commit**.
4. Confira `…onrender.com/health` dos dois serviços (o endereço exato aparece no topo de cada um).

## 3. Vercel (um projeto, dois ambientes)
1. **Settings → Build and Deployment**: **Root Directory** = `apps/web` (mantenha "Include files outside the root
   directory"); Framework Next.js; demais campos padrão; Node 22.x ou 24.x.
2. **Settings → Git → Production Branch** = `production`.
3. **Settings → Environment Variables** → `API_INTERNAL_URL` (sem barra no final e sem `/api`):
   - **Production**: `https://api.amazontrade.com.br`
   - **Preview**: `https://api-stg.amazontrade.com.br`
   (enquanto o DNS não propaga, use os endereços `…onrender.com` e faça *Redeploy* depois — é lida no **build**)
4. **Settings → Domains**:
   - `amazontrade.com.br` e `www.amazontrade.com.br` → Production;
   - `stg.amazontrade.com.br` → edite o domínio e em **Git Branch** escolha `staging`.

## 4. DNS (Registro.br → domínio → DNS → Editar zona)

| Tipo | Nome | Valor |
|---|---|---|
| `CNAME` | `api` | destino mostrado no Render em *amazon-trade-api → Settings → Custom Domains* |
| `CNAME` | `api-stg` | destino mostrado no Render em *amazon-trade-api-stg → Settings → Custom Domains* |
| `A` | *(vazio / @)* | IP mostrado pela Vercel em *Domains* |
| `CNAME` | `www` | destino mostrado pela Vercel |
| `CNAME` | `stg` | destino mostrado pela Vercel |

Use sempre os valores que cada painel exibir. Depois da propagação, Render e Vercel emitem o HTTPS sozinhos
(clique em **Verify** se demorar).

## 5. Acessos
- **Produção**: entre com `SEED_ADMIN_EMAIL`. Para criar contas da equipe, adicione na API `SEED_OPS_EMAIL`/`SEED_OPS_PASSWORD`
  e/ou `SEED_COMPLIANCE_EMAIL`/`SEED_COMPLIANCE_PASSWORD` (o seed cria na próxima partida); o papel de cada usuário pode
  ser trocado em **Backoffice → Usuários**. Revise as **tarifas** (as iniciais são de amostra) e os **parceiros** (contatos e modo de integração).
- **Staging**: `admin@`, `ops@`, `compliance@amazontrade.local`, `exportador@demo.local`, `importador@demo.local`,
  todas com a senha de `SEED_DEMO_PASSWORD`. Links de e-mail em **amazon-trade-api-stg → Logs**.
- Pré-cadastro público: `/pre-cadastro` · triagem: **Backoffice → Importadores**.

## 6. E-mail de verdade na produção (Brevo)
1. Crie a conta no Brevo e autentique o domínio `amazontrade.com.br` (registros SPF/DKIM/DMARC na mesma zona do DNS).
2. Gere uma *API key*. Na **amazon-trade-api** → Environment: `MAIL_DRIVER=brevo` e `BREVO_API_KEY=…`
   (o remetente `nao-responda@amazontrade.com.br` já está configurado).

Sem isso, quem se cadastra não recebe o link de confirmação e **não consegue enviar o cadastro para análise**.

## 7. Observações de operação
- Com disco, cada deploy da produção tem alguns segundos de indisponibilidade.
- O Render tira snapshot diário do disco; no Neon Free a restauração é limitada — com clientes, passe para um plano pago.
- Guarde uma cópia de `SECRETS_MASTER_KEY` da produção: sem ela, as credenciais de parceiros salvas no banco não abrem.
- A API de staging dorme após 15 min: abra `stg.` um minuto antes de uma apresentação.
