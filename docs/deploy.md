# Deploy sem custo — passo a passo

Caminho recomendado: **uma VM gratuita (Oracle Cloud "Always Free") rodando tudo com Docker** — banco, API, web e HTTPS. É o único jeito de ter, de graça e sem pegadinha, as três coisas que a plataforma precisa: **disco persistente** (documentos e imagens ficam em arquivo), **processo sempre ligado** (o worker de integrações roda dentro da API) e **Postgres de verdade**.

> Arquivos prontos no repositório: `Dockerfile`, `docker-compose.prod.yml`, `deploy/Caddyfile`, `.env.production.example`.
> Eles **não foram executados num Docker real por mim** (não havia Docker na máquina de desenvolvimento). Os pedaços foram validados separadamente: build da API, seed de produção rodando duas vezes (idempotente), servidor respondendo `/health` e build `standalone` do Next. Espere ajustar algum detalhe no primeiro `docker compose up`.

## 0. O que é (e não é) grátis

| Peça | Opção gratuita | Observação honesta |
|---|---|---|
| Servidor | **Oracle Cloud Always Free** (ARM Ampere A1, até 4 vCPU / 24 GB) | Exige **cartão de crédito para verificar identidade** (não cobra se ficar nos recursos "Always Free"). Às vezes não há capacidade ARM na região: tente outra *availability domain* ou mais tarde. Instâncias ociosas por muito tempo podem ser recuperadas pela Oracle. |
| HTTPS | Caddy (Let's Encrypt) | Automático, sem custo |
| Domínio | Subdomínio grátis do **DuckDNS** (`seunome.duckdns.org`) ou `IP.sslip.io` | Domínio próprio (.com.br) custa ~R$ 40/ano — opcional, depois |
| E-mail (obrigatório!) | **Brevo** (300 e-mails/dia grátis) ou Gmail com senha de app | Sem SMTP ninguém consegue **verificar o e-mail** e, portanto, enviar o cadastro à análise |
| Backup | Disco da VM + 20 GB de Object Storage grátis da Oracle | Ver passo 9 |

Alternativas e por que **não** recomendo agora:
- **Vercel (web) + Render (API) + Neon (Postgres)**: dá para ficar de graça, mas (1) o disco do Render é efêmero → documentos e imagens somem a cada deploy (precisaria de um driver S3, ex. Cloudflare R2 grátis — **posso implementar**), (2) o serviço grátis dorme e o worker de integrações para, (3) o plano Hobby da Vercel é para uso **não comercial**.
- **Google Cloud e2-micro / AWS free tier**: 1 GB de RAM é apertado para Postgres + API + Next juntos; AWS é grátis só por 12 meses.

## 1. Criar a VM (Oracle Cloud)

1. Crie a conta em cloud.oracle.com (escolha a **região inicial com cuidado — não dá para trocar**; São Paulo/Vinhedo são as mais próximas).
2. *Compute → Instances → Create instance*: imagem **Ubuntu 24.04**, shape **VM.Standard.A1.Flex** com **2 OCPU / 12 GB** (cabe no free), baixe a chave SSH.
3. Em *Networking → VCN → Security List* libere entrada **TCP 80 e 443** (0.0.0.0/0). Reserve o IP público (*Reserved public IP*, também gratuito) para ele não mudar.

## 2. Preparar a máquina

```bash
ssh -i sua-chave ubuntu@IP_DA_VM
# as imagens Ubuntu da Oracle trazem regras de iptables que bloqueiam 80/443:
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80  -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && newgrp docker
```

### 2.1 Se a VM for a "Micro" (AMD, 1 GB de RAM) — faça isto ANTES de qualquer build

```bash
sudo fallocate -l 3G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
free -h     # deve mostrar ~3 GB de Swap
```
Rodando, o conjunto (Postgres + API + Next + Caddy) usa ~500 MB; o que pesa é o **build** (Next + TypeScript). Por isso, no passo 6 construa as imagens **uma de cada vez** (indicado lá). Leva mais tempo (10–20 min no primeiro build), mas funciona. Se ainda assim o build for morto por falta de memória, a saída é construir as imagens fora da VM (GitHub Actions grátis → GitHub Container Registry) e só baixá-las na VM — me peça que eu monto o workflow.

## 3. Domínio gratuito

1. Em duckdns.org crie um subdomínio (ex.: `amazontrade`) apontando para o **IP da VM**.
2. Seu endereço será `https://amazontrade.duckdns.org`.

## 4. Baixar o código e configurar

```bash
git clone <URL-do-repositório> amazon-trade && cd amazon-trade
git checkout feat/amazon-trade        # ou a branch de produção
cp .env.production.example .env.production
nano .env.production
```

Preencha, no mínimo:
- `DOMAIN`, `WEB_ORIGIN` (`https://…`), `PUBLIC_API_URL` (`https://…/api`)
- `POSTGRES_PASSWORD`, `JWT_SECRET` (`openssl rand -base64 48`) e `SECRETS_MASTER_KEY` (`openssl rand -base64 32`) — **guarde uma cópia segura**: perder a `SECRETS_MASTER_KEY` impede ler os segredos de integração salvos.
- `SMTP_URL` e `MAIL_FROM` (veja passo 5)
- `SEED_ADMIN_EMAIL` e `SEED_ADMIN_PASSWORD` (mín. 12 caracteres)

## 5. E-mail (SMTP)

- **Brevo**: crie conta, valide o remetente, gere uma *SMTP key*; `SMTP_URL=smtp://LOGIN:CHAVE@smtp-relay.brevo.com:587`.
- **Gmail** (para testar): ative verificação em 2 etapas, crie uma *senha de app*; `SMTP_URL=smtps://conta%40gmail.com:SENHA@smtp.gmail.com:465`.

## 6. Subir tudo

```bash
# VM Micro (1 GB): construa uma imagem por vez para não estourar a memória
docker compose -f docker-compose.prod.yml --env-file .env.production build api
docker compose -f docker-compose.prod.yml --env-file .env.production build web
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
docker compose -f docker-compose.prod.yml --env-file .env.production ps       # tudo "healthy/running"
docker compose -f docker-compose.prod.yml --env-file .env.production logs -f api
```

As migrations do banco rodam sozinhas quando a API sobe. O primeiro build leva alguns minutos.

## 7. Seed

O seed é **idempotente** (pode rodar a cada deploy) e tem dois perfis. Escolha pelo objetivo do ambiente:

### 7.1 Seed COMPLETO — igual ao local (demonstração / teste / pré-lançamento)

Cria tudo o que você vê em desenvolvimento: equipe (admin, operações, compliance), **parceiros sandbox** que respondem sozinhos, exportador e importador demo já aprovados e 3 produtos com foto, além das tarifas de amostra e da chave de preço.

No `.env.production` defina:
```
ALLOW_SANDBOX=true
SEED_PROFILE=full
SEED_DEMO_PASSWORD=uma-senha-longa-sua      # mín. 12 caracteres; vale para todas as contas abaixo
```
e rode:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build   # recarrega o ALLOW_SANDBOX
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm api node dist/db/seed.js
```
Contas criadas: `admin@amazontrade.local`, `ops@amazontrade.local`, `compliance@amazontrade.local`, `exportador@demo.local`, `importador@demo.local` — todas com a `SEED_DEMO_PASSWORD` (nenhuma senha fica fixa no código em produção). Com `ALLOW_SANDBOX=true` o botão **"Simular parceiros (sandbox)"** do backoffice funciona também aí.

> Use o perfil completo num ambiente **separado do real** (ou antes do lançamento). Ele cria empresas fictícias e parceiros simulados; se depois você quiser operar de verdade, suba um banco novo com o perfil enxuto.

### 7.2 Seed ENXUTO — produção real (sem clientes falsos)

Sem `SEED_PROFILE`/`ALLOW_SANDBOX`. Cria:

| O quê | Detalhe |
|---|---|
| Equipe | Administrador (`SEED_ADMIN_*`), e opcionalmente Operações e Compliance (`SEED_OPS_*`, `SEED_COMPLIANCE_*`) — e-mail já verificado |
| Parceiros | Um por tipo do núcleo em **modo MANUAL**: as tarefas caem na fila da operação (que as conclui à mão em `/admin/shipments/:id`) até a integração real ser configurada |
| Preços | Chave **TABELA** em todos os serviços e tarifas: as de `SEED_TARIFFS_FILE` (JSON com as reais) ou as de **AMOSTRA** (sinalizadas) |

> O sandbox é bloqueado em produção, salvo `ALLOW_SANDBOX=true`. Para tarifas reais, monte um JSON no formato do backoffice e aponte `SEED_TARIFFS_FILE` (monte o arquivo com `-v $PWD/tarifas.json:/data/tarifas.json`), ou cadastre pelo backoffice.

## 8. Primeiro acesso e ajustes

1. Abra `https://SEU_DOMINIO`, entre com o administrador (`/login` → você cai em `/admin`).
2. **Parceiros**: renomeie os provisórios, coloque os contatos e, quando houver integração, configure (API / e-mail / WhatsApp).
3. **Tarifas**: substitua as de amostra pelas negociadas; **Preços**: confirme TABELA/API.
4. Convide Compliance/Operações (Usuários) e teste um fluxo completo com contas de teste suas.

## 9. Backup e atualização

- **Backup diário do banco** (cron do host):
  ```bash
  0 3 * * * docker compose -f /home/ubuntu/amazon-trade/docker-compose.prod.yml exec -T db pg_dump -U amazon amazon_trade | gzip > /home/ubuntu/backups/db-$(date +\%F).sql.gz
  ```
  Copie para fora da VM (Object Storage da Oracle ou outro). Os **documentos** estão no volume `storage` — inclua-o no backup (`docker run --rm -v amazon-trade_storage:/d -v $PWD:/b alpine tar czf /b/storage.tgz -C /d .`).
- **Atualizar**: `git pull && docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build` e rode o seed de novo (idempotente).
- **Monitorar**: UptimeRobot (grátis) em `https://SEU_DOMINIO/api/health`; `docker compose logs -f api` para ver falhas de integração.

## 10. Checklist de segurança antes de abrir ao público

- [ ] Segredos longos e únicos; `.env.production` fora do Git
- [ ] Acesso SSH só por chave; firewall só com 22/80/443
- [ ] SMTP testado (cadastre uma conta nova e confirme que o e-mail chega)
- [ ] Backup do banco **e** do volume de documentos testado (restaurar de verdade uma vez)
- [ ] Tarifas de amostra substituídas (ou aviso aceito conscientemente)
- [ ] Política de privacidade/termos revisados pelo jurídico (a LGPD está no guia de parceiros)
- [ ] Ambiente real **sem** `SEED_PROFILE=full` / `ALLOW_SANDBOX` (esses são só para demonstração)

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Site não abre | Portas 80/443 bloqueadas (Security List **e** iptables) ou DNS ainda propagando |
| Caddy sem certificado | `DOMAIN` não aponta para o IP da VM |
| Cadastro não envia e-mail | `SMTP_URL`/`MAIL_FROM` errados — ver `logs api` |
| Login funciona mas "sessão cai" | `WEB_ORIGIN`/`PUBLIC_API_URL` sem `https://` ou domínio diferente do acessado |
| Falha no build (memória) | VM pequena: use 2 OCPU / 12 GB ou crie um *swap* de 2 GB |
