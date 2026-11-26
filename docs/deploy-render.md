# Deploy no Render (gratuito) com banco no Neon

Tudo já está descrito em [`render.yaml`](../render.yaml): dois serviços (API e Web). Você só cria as contas e cola os valores.

## Limites do plano gratuito (conferidos na documentação do Render em nov/2026)
- O serviço **dorme após 15 min** sem acesso; a primeira visita depois disso leva cerca de 1 min (API e Web dormem separadamente).
- **750 horas por mês** somando todos os serviços gratuitos da conta (suficiente para uso esporádico; dois serviços ligados 24 h estouram).
- **Sem disco persistente** → os arquivos ficam no banco (`STORAGE_DRIVER=db`, já configurado).
- **SMTP bloqueado** → e-mail por API HTTP (Brevo) ou apenas nos logs.
- O Postgres gratuito do Render expira em 30 dias → usamos o **Neon**.
- Enquanto a API dorme, a fila de integrações fica parada (volta ao acordar).

## 1. Banco (Neon)
1. Crie uma conta em <https://neon.tech> e um projeto (região próxima de *US East*).
2. Copie a **connection string** (formato `postgresql://…?sslmode=require`). Ela é um segredo: cole só no Render.

## 2. Render
1. Crie uma conta em <https://render.com> entrando com o GitHub e autorize o repositório.
2. **New → Blueprint** → repositório `plataforma-exportacao-v2` → branch **`feat/amazon-trade`**.
3. Preencha o que for pedido:

| Variável | Serviço | Valor |
|---|---|---|
| `DATABASE_URL` | api | connection string do Neon |
| `WEB_ORIGIN` | api | `https://amazon-trade-web.onrender.com` |
| `PUBLIC_API_URL` | api | `https://amazon-trade-web.onrender.com/api` |
| `SEED_DEMO_PASSWORD` | api | senha forte (12+ caracteres) das contas de demonstração |
| `BREVO_API_KEY`, `MAIL_FROM` | api | deixe em branco por enquanto |
| `TRADE_LEGAL_NAME`, `TRADE_TAX_ID`, `TRADE_ADDRESS` | api | dados da empresa (vão para o contrato) |
| `API_INTERNAL_URL` | web | `https://amazon-trade-api.onrender.com` |

4. **Apply** e aguarde os dois builds.
5. **Confira os endereços reais.** Se o nome já existir, o Render acrescenta um sufixo (ex.: `amazon-trade-api-x1y2`). Nesse caso corrija as variáveis acima e, no serviço *web*, faça **Manual Deploy → Clear build cache & deploy** (`API_INTERNAL_URL` é lida no build).

## 3. Primeiro acesso
Contas criadas pelo seed, todas com a senha de `SEED_DEMO_PASSWORD`:
`admin@`, `ops@`, `compliance@amazontrade.local`, `exportador@demo.local`, `importador@demo.local`.

- Formulário público: `/pre-cadastro` · triagem: **Backoffice → Importadores** (`ops@` ou `compliance@`).
- Com `MAIL_DRIVER=console`, os links de confirmação e convite aparecem em **amazon-trade-api → Logs**.

## 4. E-mail de verdade (Brevo)
1. Crie uma conta no Brevo, valide um remetente e gere uma *API key*.
2. No serviço *api*: `MAIL_DRIVER=brevo`, `BREVO_API_KEY=…`, `MAIL_FROM=Amazon Trade <remetente-validado>`.

Sem isso, quem se cadastra não recebe o link de confirmação e **não consegue enviar o cadastro para análise**.

## 5. Antes de ter clientes reais
O Blueprint sobe o perfil de **demonstração**, com parceiros **simulados** que concluem tarefas sozinhos. Para operar de verdade:
1. use um banco novo e limpo;
2. troque `SEED_PROFILE`/`ALLOW_SANDBOX`/`SEED_DEMO_PASSWORD` por `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (e opcionalmente `SEED_OPS_*`, `SEED_COMPLIANCE_*`) — o seed cria parceiros em modo **manual**, aguardando os conectores;
3. guarde uma cópia de `SECRETS_MASTER_KEY` e ative backups do banco;
4. passe para um plano pago (sem hibernação) e use domínio próprio.
