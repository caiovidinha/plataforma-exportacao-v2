# Deploy: produção e staging (Vercel + Render + Neon)

| | Produção | Staging (demonstração) |
|---|---|---|
| Branch do git | `production` | `staging` |
| Site (Vercel) | `https://amazontrade.com.br` (+ `www.`) | `https://stg.amazontrade.com.br` |
| API (Render) | `https://api.amazontrade.com.br` · Starter + disco 5 GB | `https://api-stg.amazontrade.com.br` · grátis (dorme) |
| Banco | Postgres do Render (`amazon-trade-db`, sempre ligado, só rede interna) | Neon grátis (dorme junto com a API) |
| Dados | limpo: só a equipe, parceiros em modo manual | contas demo, empresas aprovadas, produtos, parceiros simulados |
| E-mail | Brevo (de verdade) | só nos logs da API |

**Por que a produção não fica no Neon grátis:** o plano grátis do Neon tem uma cota mensal de processamento por projeto
e só "dorme" após 5 min sem consultas. A API de produção consulta a fila de integrações a cada poucos segundos, então o
banco nunca dormiria e a cota acabaria no meio do mês (o Neon suspende o banco até o mês seguinte). O staging dorme
junto com a API grátis do Render, então cabe folgado no Neon.

**Fluxo de trabalho:** desenvolva e envie para `staging` → confira em `stg.` → junte em `production`:

```bash
git checkout production && git merge staging && git push && git checkout staging
```

## Custos (nov/2026, confira na hora de contratar)
- **Render**: cobra por serviço. API de produção Starter (US$ 7/mês) + disco de 5 GB (US$ 1,25/mês) + Postgres
  `basic-256mb` (cerca de US$ 6/mês + armazenamento). Staging no plano grátis; para não dormir, troque `plan: free` por
  `plan: starter` no [`render.yaml`](../render.yaml) (+US$ 7/mês).
- **Neon Free**: US$ 0.
- **Vercel**: o Hobby (grátis) é para uso **não comercial**; para o site da empresa o correto é o **Pro** (US$ 20/mês).

---

## Passo a passo a partir do que já existe

Situação de partida: Blueprint no Render apontando para `feat/amazon-trade`, com a `amazon-trade-api` (Starter) usando
o Neon com dados de demonstração; projeto na Vercel criado; DNS ainda sem registros.

### 1. Render — preparar a API de produção
No serviço **amazon-trade-api → Environment**:
- adicione `SEED_ADMIN_EMAIL` (seu e-mail) e `SEED_ADMIN_PASSWORD` (12+ caracteres) — será o admin da produção;
- confira se `MAIL_DRIVER` = `console`;
- apague `SEED_DEMO_PASSWORD`;
- **Save only** (sem deploy).

### 2. Render — apontar o Blueprint para a nova configuração
1. **Blueprints → (o seu) → Settings → Branch** = `production` → salve.
2. Clique em **Manual Sync**. A revisão deve mostrar:
   - **criar** o banco `amazon-trade-db` (Postgres `basic-256mb`);
   - **criar** o serviço `amazon-trade-api-stg` (grátis);
   - **atualizar** a `amazon-trade-api` (branch `production`, perfil de produção, `DATABASE_URL` vindo do novo banco).
   Se pedir valores para o staging, preencha `SEED_DEMO_PASSWORD` e deixe `DATABASE_URL` para o passo 4.
3. Confirme e aguarde. Em **amazon-trade-api → Logs** deve aparecer o seed terminando (`[seed] concluído`) e o servidor
   subindo. Teste `https://amazon-trade-api.onrender.com/health` (o endereço exato aparece no topo do serviço).

O primeiro deploy do staging vai falhar por falta do banco — é esperado, resolve no passo 4.

### 3. Neon — deixar só para o staging
A produção já saiu do Neon. Limpe os dados de demonstração antigos (as fotos deles ficaram no disco da produção, então
no staging apareceriam quebradas): **SQL Editor**, branch principal, rode

```sql
DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;
```

Depois, em **Connect**, copie a connection string (com `sslmode=require`). Não é preciso criar branches: o Neon agora
serve só ao staging.

### 4. Render — subir o staging
**amazon-trade-api-stg → Environment**: `DATABASE_URL` = connection string do Neon; `SEED_DEMO_PASSWORD` (se ainda não
preencheu) → **Save, rebuild and deploy**. Confira `https://amazon-trade-api-stg.onrender.com/health`.

### 5. Vercel — um projeto, dois ambientes
1. **Settings → Build and Deployment**: **Root Directory** = `apps/web` (mantenha "Include files outside the root
   directory"); Framework Next.js; demais campos padrão; Node 22.x ou 24.x.
2. **Settings → Git → Production Branch** = `production`.
3. **Settings → Environment Variables** → `API_INTERNAL_URL` (sem barra no final e sem `/api`). Por enquanto use os
   endereços do Render (o DNS ainda não existe):
   - **Production**: `https://amazon-trade-api.onrender.com`
   - **Preview**: `https://amazon-trade-api-stg.onrender.com`
4. **Deployments**: faça **Redeploy** do último deploy da branch `production` e do da branch `staging`
   (se não houver deploy do `staging`, qualquer push nele cria um).
5. **Settings → Domains**:
   - adicione `amazontrade.com.br` e `www.amazontrade.com.br` (um redirecionando para o outro) → Production;
   - adicione `stg.amazontrade.com.br` → edite e em **Git Branch** escolha `staging`.

### 6. DNS — Registro.br
Pegue os valores: no Render, **Settings → Custom Domains** de cada API (`api.` e `api-stg.` já aparecem, vindos do
Blueprint); na Vercel, **Settings → Domains**. No Registro.br: **domínio → DNS → Editar zona** e crie:

| Tipo | Nome | Valor |
|---|---|---|
| `CNAME` | `api` | destino do Render (amazon-trade-api) |
| `CNAME` | `api-stg` | destino do Render (amazon-trade-api-stg) |
| `A` | *(vazio / @)* | IP mostrado pela Vercel |
| `CNAME` | `www` | destino mostrado pela Vercel |
| `CNAME` | `stg` | destino mostrado pela Vercel |

Salve. A zona do Registro.br publica em alguns minutos; depois clique em **Verify** no Render e na Vercel (o HTTPS é
emitido sozinho).

### 7. Trocar para os endereços definitivos
Quando `https://api.amazontrade.com.br/health` e `https://api-stg.amazontrade.com.br/health` responderem: na Vercel,
mude `API_INTERNAL_URL` para `https://api.amazontrade.com.br` (Production) e `https://api-stg.amazontrade.com.br`
(Preview) e faça **Redeploy** dos dois (a variável é lida no build).

### 8. Conferir
- `https://amazontrade.com.br/login` → entre com `SEED_ADMIN_EMAIL`. Revise **tarifas** (as iniciais são de amostra) e
  **parceiros** (contatos e modo de integração).
- `https://stg.amazontrade.com.br/login` → `admin@`, `ops@`, `compliance@amazontrade.local`, `exportador@demo.local`,
  `importador@demo.local`, com a senha de `SEED_DEMO_PASSWORD`. Links de e-mail em **amazon-trade-api-stg → Logs**.

### 9. E-mail de verdade na produção (Brevo)
1. Crie a conta no Brevo e autentique o domínio `amazontrade.com.br` (ele mostra registros SPF/DKIM/DMARC: crie na mesma
   zona do Registro.br).
2. Gere uma *API key*. Na **amazon-trade-api → Environment**: `MAIL_DRIVER=brevo` e `BREVO_API_KEY=…` (o remetente
   `nao-responda@amazontrade.com.br` já está configurado).

Sem isso, quem se cadastra na produção não recebe o link de confirmação e **não consegue enviar o cadastro para análise**.

---

## Equipe na produção
Para criar contas da equipe, adicione na API `SEED_OPS_EMAIL`/`SEED_OPS_PASSWORD` e/ou
`SEED_COMPLIANCE_EMAIL`/`SEED_COMPLIANCE_PASSWORD` (o seed cria na próxima partida). O papel de cada usuário pode ser
trocado em **Backoffice → Usuários**.

## Observações de operação
- Com disco, cada deploy da produção tem alguns segundos de indisponibilidade.
- O banco de produção não aceita conexões de fora do Render (`ipAllowList: []`). Para consultar de fora, libere seu IP
  em **amazon-trade-db → Networking**, e remova depois.
- O Render tira snapshot diário do disco; os backups do Postgres dependem do plano — confira em **amazon-trade-db → Recovery**.
- Guarde uma cópia de `SECRETS_MASTER_KEY` da produção: sem ela, as credenciais de parceiros salvas no banco não abrem.
- A API de staging dorme após 15 min: abra `stg.` um minuto antes de uma apresentação.
