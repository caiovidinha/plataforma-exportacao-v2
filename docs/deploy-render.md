# Deploy: site na Vercel, API no Render, banco no Neon

| Peça | Onde | Endereço |
|---|---|---|
| Site (Next.js) | Vercel | `https://amazontrade.com.br` (e `www.` redirecionando) |
| API (Fastify) | Render, plano **Starter** + disco — [`render.yaml`](../render.yaml) | `https://api.amazontrade.com.br` |
| Banco (Postgres) | Neon (US East) | — |

O navegador fala só com o site: as chamadas `/api/*` são repassadas pela Vercel para a API (mesmo domínio ⇒ cookies de
sessão sem CORS). O endereço `api.` é usado diretamente para imagens, links assinados de documentos e **webhooks dos
parceiros** (`https://api.amazontrade.com.br/webhooks/{parceiro}`).

Os três ficam na costa leste dos EUA (Render *Virginia*, Vercel *iad1*, Neon *US East*): o repasse site → API → banco
fica rápido. O Render não tem região no Brasil.

## Custos (nov/2026, confira na hora de contratar)
- **Render Starter**: US$ 7/mês (512 MB, 0,5 CPU, não dorme, HTTPS automático no domínio próprio).
- **Disco de 5 GB** para documentos: US$ 0,25 por GB/mês ⇒ US$ 1,25/mês (cobrado pelo tamanho reservado; dá para aumentar depois, não diminuir).
- **Neon Free**: US$ 0 (0,5 GB; o banco "adormece" sem uso e acorda em menos de 1 s).
- **Vercel**: o plano Hobby (grátis) é para uso **não comercial**; para o site da empresa o correto é o **Pro** (US$ 20/mês).
  Alternativa mais barata: o site também no Render Starter (+US$ 7/mês).

## 1. Banco (Neon)
1. Crie uma conta em <https://neon.tech> e um projeto na região **US East (N. Virginia)**.
2. Copie a **connection string** (formato `postgresql://…?sslmode=require`). Ela é um segredo: cole só no Render.

## 2. API (Render)
1. Crie uma conta em <https://render.com> entrando com o GitHub, autorize o repositório e cadastre um cartão.
2. **New → Blueprint** → repositório `plataforma-exportacao-v2` → branch **`feat/amazon-trade`**.
3. Preencha o que for pedido:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | connection string do Neon |
| `SEED_DEMO_PASSWORD` | senha forte (12+ caracteres) das contas de demonstração |
| `BREVO_API_KEY`, `MAIL_FROM` | deixe em branco por enquanto |
| `TRADE_LEGAL_NAME`, `TRADE_TAX_ID`, `TRADE_ADDRESS` | dados da empresa (vão para o contrato) |

`WEB_ORIGIN` (`https://amazontrade.com.br`) e `PUBLIC_API_URL` (`https://api.amazontrade.com.br`) já vêm no blueprint;
se o site for ficar em outro endereço, troque `WEB_ORIGIN` em **Environment**.

4. **Apply** e aguarde o build. Confira `https://amazon-trade-api.onrender.com/health` (o Render mostra o endereço exato).
5. Em **Settings → Custom Domains** o `api.amazontrade.com.br` já aparece, aguardando o DNS (passo 4).

## 3. Site (Vercel)
1. **Add New → Project** → importe `plataforma-exportacao-v2`.
2. **Settings → Build and Deployment**:
   - **Root Directory**: `apps/web` (obrigatório — é um monorepo; mantenha "Include files outside the root directory").
   - **Framework**: Next.js; Build/Install/Output: padrões. **Node.js**: 22.x ou 24.x.
3. **Settings → Environment Variables** (Production e Preview):
   `API_INTERNAL_URL` = `https://api.amazontrade.com.br` (sem barra no final e sem `/api`).
   Enquanto o DNS da API não propaga, use o endereço `…onrender.com` e faça *Redeploy* depois — ela é lida no **build**.
4. **Settings → Git → Production Branch**: `feat/amazon-trade`.
5. **Settings → Domains**: adicione `amazontrade.com.br` e `www.amazontrade.com.br` (redirecionando para o principal).

## 4. DNS (no painel onde o domínio está — para `.com.br`, normalmente o Registro.br)
No Registro.br: domínio → **DNS → Editar zona** (se pedir, ative o "modo avançado" / DNS do Registro.br). Crie:

| Tipo | Nome | Valor |
|---|---|---|
| `CNAME` | `api` | o destino que o Render mostra em *Custom Domains* (ex.: `amazon-trade-api.onrender.com`) |
| `A` | *(vazio / @)* | o IP que a Vercel mostra em *Domains* |
| `CNAME` | `www` | o destino que a Vercel mostra em *Domains* |

Use sempre os valores que cada painel exibir. A propagação costuma levar de minutos a algumas horas; quando terminar,
Render e Vercel emitem o certificado HTTPS sozinhos (clique em **Verify** se demorar).

## 5. Primeiro acesso
Contas criadas pelo seed, todas com a senha de `SEED_DEMO_PASSWORD`:
`admin@`, `ops@`, `compliance@amazontrade.local`, `exportador@demo.local`, `importador@demo.local`.

- Formulário público: `/pre-cadastro` · triagem: **Backoffice → Importadores** (`admin@`, `ops@` ou `compliance@`).
- Com `MAIL_DRIVER=console`, os links de confirmação e convite aparecem em **amazon-trade-api → Logs** no Render.

## 6. E-mail de verdade (Brevo)
1. Crie uma conta no Brevo e autentique o domínio `amazontrade.com.br` (ele pede registros DNS: SPF, DKIM, DMARC).
2. Gere uma *API key* e, na API (Render): `MAIL_DRIVER=brevo`, `BREVO_API_KEY=…`,
   `MAIL_FROM=Amazon Trade <nao-responda@amazontrade.com.br>`.

Sem isso, quem se cadastra não recebe o link de confirmação e **não consegue enviar o cadastro para análise**.

## 7. Observações de operação
- Com disco, cada deploy tem alguns segundos de indisponibilidade (o Render não sobe duas instâncias com o mesmo disco).
- O Render tira snapshot diário do disco; no Neon, os backups/restauração do plano Free são limitados — ao ter clientes, passe para um plano pago.
- Guarde uma cópia de `SECRETS_MASTER_KEY` (Render → Environment): sem ela, as credenciais de parceiros salvas no banco não podem ser lidas.

## 8. Antes de ter clientes reais
O Blueprint sobe o perfil de **demonstração**, com parceiros **simulados** que concluem tarefas sozinhos. Para operar de verdade:
1. use um banco novo e limpo;
2. troque `SEED_PROFILE`/`ALLOW_SANDBOX`/`SEED_DEMO_PASSWORD` por `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (e opcionalmente `SEED_OPS_*`, `SEED_COMPLIANCE_*`) — o seed cria parceiros em modo **manual**, aguardando os conectores.
