# Deploy gratuito: site na Vercel, API no Render, banco no Neon

- **Site (Next.js)** → Vercel. O navegador só fala com o site; as chamadas `/api/*` são repassadas pela Vercel para a API
  (mesmo domínio ⇒ cookies de sessão funcionam sem CORS).
- **API (Fastify)** → Render, descrita em [`render.yaml`](../render.yaml).
- **Banco (Postgres)** → Neon.

A ordem importa: banco → API → site → voltar na API e informar o endereço do site.

## Limites do plano gratuito (conferidos em nov/2026)
- A API no Render **dorme após 15 min** sem acesso; a primeira chamada depois disso leva cerca de 1 min (o site na Vercel não dorme).
- **750 horas por mês** de serviços gratuitos no Render (uma API ligada o mês inteiro cabe).
- **Sem disco persistente** no Render → os arquivos ficam no banco (`STORAGE_DRIVER=db`, já configurado).
- **SMTP bloqueado** no Render → e-mail por API HTTP (Brevo) ou apenas nos logs.
- O Postgres gratuito do Render expira em 30 dias → usamos o **Neon**.
- Enquanto a API dorme, a fila de integrações fica parada (volta ao acordar).

## 1. Banco (Neon)
1. Crie uma conta em <https://neon.tech> e um projeto (região próxima de *US East*).
2. Copie a **connection string** (formato `postgresql://…?sslmode=require`). Ela é um segredo: cole só no Render.

## 2. API (Render)
1. Crie uma conta em <https://render.com> entrando com o GitHub e autorize o repositório.
2. **New → Blueprint** → repositório `plataforma-exportacao-v2` → branch **`feat/amazon-trade`**.
3. Preencha o que for pedido (os endereços do site você ainda não tem: ponha um provisório e corrija no passo 4):

| Variável | Valor |
|---|---|
| `DATABASE_URL` | connection string do Neon |
| `WEB_ORIGIN` | endereço do site na Vercel, ex.: `https://amazon-trade.vercel.app` |
| `PUBLIC_API_URL` | o mesmo + `/api`, ex.: `https://amazon-trade.vercel.app/api` |
| `SEED_DEMO_PASSWORD` | senha forte (12+ caracteres) das contas de demonstração |
| `BREVO_API_KEY`, `MAIL_FROM` | deixe em branco por enquanto |
| `TRADE_LEGAL_NAME`, `TRADE_TAX_ID`, `TRADE_ADDRESS` | dados da empresa (vão para o contrato) |

4. **Apply** e aguarde o build. Anote o endereço da API (ex.: `https://amazon-trade-api.onrender.com`) e confira que
   `https://…onrender.com/health` responde.

## 3. Site (Vercel)
1. **Add New → Project** → importe `plataforma-exportacao-v2`.
2. Em **Settings → Build and Deployment**:
   - **Root Directory**: `apps/web` (obrigatório — é um monorepo; deixe marcado "Include files outside the root directory").
   - **Framework**: Next.js. Build/Install/Output: deixe os padrões.
   - **Node.js Version**: 22.x ou 24.x.
3. Em **Settings → Environment Variables** (Production e Preview):
   - `API_INTERNAL_URL` = endereço da API do passo 2.4, **sem** barra no final e sem `/api`.
   - `NEXT_TELEMETRY_DISABLED` = `1` (opcional).
4. Em **Settings → Git → Production Branch**: `feat/amazon-trade` (ou faça o deploy dessa branch).
5. **Deploy**. `API_INTERNAL_URL` é lida no **build**: se mudar o endereço da API, faça *Redeploy*.

## 4. Fechar o círculo
No Render, serviço **amazon-trade-api → Environment**, ajuste `WEB_ORIGIN` e `PUBLIC_API_URL` para o domínio real do
site na Vercel (ele vai nos links dos e-mails e no contrato) e salve (o Render reinicia a API).

## 5. Primeiro acesso
Contas criadas pelo seed, todas com a senha de `SEED_DEMO_PASSWORD`:
`admin@`, `ops@`, `compliance@amazontrade.local`, `exportador@demo.local`, `importador@demo.local`.

- Formulário público: `/pre-cadastro` · triagem: **Backoffice → Importadores** (`admin@`, `ops@` ou `compliance@`).
- Com `MAIL_DRIVER=console`, os links de confirmação e convite aparecem em **amazon-trade-api → Logs** no Render.

## 6. E-mail de verdade (Brevo)
1. Crie uma conta no Brevo, valide um remetente e gere uma *API key*.
2. Na API (Render): `MAIL_DRIVER=brevo`, `BREVO_API_KEY=…`, `MAIL_FROM=Amazon Trade <remetente-validado>`.

Sem isso, quem se cadastra não recebe o link de confirmação e **não consegue enviar o cadastro para análise**.

## 7. Antes de ter clientes reais
O Blueprint sobe o perfil de **demonstração**, com parceiros **simulados** que concluem tarefas sozinhos. Para operar de verdade:
1. use um banco novo e limpo;
2. troque `SEED_PROFILE`/`ALLOW_SANDBOX`/`SEED_DEMO_PASSWORD` por `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (e opcionalmente `SEED_OPS_*`, `SEED_COMPLIANCE_*`) — o seed cria parceiros em modo **manual**, aguardando os conectores;
3. guarde uma cópia de `SECRETS_MASTER_KEY` e ative backups do banco;
4. passe a API para um plano pago (sem hibernação) e use domínio próprio.
