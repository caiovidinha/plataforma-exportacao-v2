# Emissão de NF-e

A plataforma monta a NF-e de exportação a partir do pedido (emitente = cadastro do exportador; destinatário = importador;
item = produto/NCM, quantidade e valor da fatura; CFOP 7101/7102) e a emite pelo **provedor fiscal** ativo.

| Modo (`FISCAL_MODE`) | Comportamento |
|---|---|
| `AUTO` (padrão) | usa a SEFAZ se estiver disponível; senão gera a nota **provisória** |
| `PROVISIONAL` | sempre provisória |
| `SEFAZ` | só SEFAZ; sem conexão, recusa (503 `sefaz_unavailable`) |

## Nota provisória (hoje)
- Número `NFP-AAAA-000001`, **sem chave de acesso e sem protocolo**, PDF com marca "SEM VALOR FISCAL" nos documentos do embarque (tipo `NF_E`).
- **Não conclui** a tarefa "Nota fiscal emitida" — só a NF-e autorizada (ou uma NF-e já emitida e cadastrada com chave válida) conclui.
- Valores em USD; a conversão para reais (câmbio do dia) é feita na transmissão.
- Os dados fiscais ficam gravados em `invoices.fiscal_data`, para transmitir depois sem refazer.

## Conexão com a SEFAZ (pendente)
`modules/fiscal/providers.ts` → `SefazFiscalProvider` implementa o contrato `FiscalProvider`, mas **ainda não transmite**
(`IMPLEMENTED = false`). Falta:
1. Montar o XML da NF-e (layout 4.00; `idDest=3`, exportação, grupo `exporta`) e validar contra os XSD.
2. Assinar com o **certificado digital A1** do emitente (cada exportador tem o seu; hoje há só `FISCAL_CERT_PATH` global — para multiexportador será preciso guardar um certificado por empresa, cifrado como os segredos de integração).
3. Enviar a `NFeAutorizacao4` do web service da UF do emitente (homologação antes de produção), tratar lote/recibo, autorização, rejeição e contingência.
4. Eventos: cancelamento, carta de correção, e o registro do desembaraço/averbação da exportação.

Alternativa mais rápida: um **emissor de NF-e por API** (Focus NFe, PlugNotas/Tecnospeed, eNotas…), que cuida de XML, assinatura e SEFAZ. Basta um provedor
que implemente `FiscalProvider` chamando essa API; o resto (rotas, telas, nota provisória → transmissão) não muda.

## Endpoints
- `GET /fiscal/status` — modo, ambiente e se a SEFAZ está disponível.
- `POST /shipments/:id/invoices/issue` `{ cfop?, issueDate?, notes? }` — emite (provisória ou SEFAZ). Uma NF-e ativa da plataforma por embarque.
- `POST /shipments/:id/invoices/:invoiceId/transmit` — transmite uma provisória à SEFAZ (503 se indisponível).
- Cancelar nota provisória: `DELETE /shipments/:id/invoices/:invoiceId`. Autorizada exige evento de cancelamento na SEFAZ (409 `nfe_cancel_requires_sefaz`).
