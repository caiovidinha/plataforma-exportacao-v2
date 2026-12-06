import { resolveOptions, type CompanyType, type FieldDef, type SectionDef } from '@amazon-trade/shared'

/**
 * Geradores de DADOS FICTÍCIOS para testes e para o seed de demonstração (nunca usados em produção).
 * Tudo é derivado das definições do cadastro, então acompanha mudanças nos campos automaticamente.
 */

/** Valor válido plausível para um campo. */
export function sampleValue(f: FieldDef): unknown {
  switch (f.type) {
    case 'text': return f.key === 'bankCode' ? '001' : `Sample ${f.key}`.slice(0, 80)
    case 'textarea': return 'Texto de exemplo'
    case 'number': return 10
    case 'boolean': return true
    case 'date': return '2020-05-10'
    case 'email': return 'contato@example.com'
    case 'phone': return '+55 91 99999-0000'
    case 'country': return 'BR'
    case 'url': return 'https://example.com'
    case 'cnpj': return '11222333000181'
    case 'cpf': return '52998224725'
    case 'iban': return 'DE89370400440532013000'
    case 'swift': return 'DEUTDEFF'
    case 'select': return resolveOptions(f)[0]!.value
    case 'multiselect': return [resolveOptions(f)[0]!.value]
    case 'tags': return ['tag']
    case 'ncm': return ['08012100']
  }
}

export function sampleItem(section: SectionDef): Record<string, unknown> {
  const item: Record<string, unknown> = {}
  for (const f of section.fields) {
    if (f.showIf) continue
    item[f.key] = sampleValue(f)
  }
  // coerência para campos condicionais
  if (section.key === 'importRegulatory') item.notifySameAsConsignee = 'YES'
  if (section.key === 'insuranceInfo') { item.hasCargoInsurance = 'NO'; item.claimsLast3Years = 'NONE' }
  if (section.key === 'tradeRegistrations') item.hasExportExperience = 'NO'
  if (section.key === 'credit') item.hasPaymentDefaults = 'NO'
  return item
}

export function sampleSectionData(section: SectionDef, companyType: CompanyType, seq = 0) {
  const item = sampleItem(section)
  if (section.key === 'company') {
    if (companyType === 'EXPORTER') {
      item.legalName = `Exportadora Teste ${seq} Ltda.`
      item.cnpj = ['11222333000181', '45723174000110', '11444777000161'][seq % 3]
    } else {
      item.legalName = `Importer Test ${seq} GmbH`
      item.taxId = `DE${100000000 + seq}`
      item.country = 'DE'
    }
  }
  if (section.key === 'declarations') for (const f of section.fields) item[f.key] = true
  if (!section.repeatable) return item
  const items = Array.from({ length: Math.max(section.repeatable.min, 1) }, () => ({ ...item }))
  return { items }
}

// ------------------------------------------------------------------ perfis realistas das empresas de demonstração
type Profile = Record<string, Record<string, unknown> | Record<string, unknown>[]>

/**
 * Dados FICTÍCIOS, porém verossímeis, das duas empresas de demonstração (Castanhas do Xingu e Nordic Nuts),
 * para telas e apresentações não mostrarem "Sample …". Domínios `.example` (reservados, não pertencem a ninguém).
 */
export const DEMO_PROFILES: Record<CompanyType, Profile> = {
  EXPORTER: {
    company: { tradeName: 'Castanhas do Xingu', stateRegistration: '15.284.731-6', municipalRegistration: '0948213', cnaePrimary: '4637-1/99', legalNature: 'Sociedade empresária limitada', foundedAt: '2009-03-18', shareCapital: 2500000, website: 'https://castanhasdoxingu.example', description: 'Beneficiamento e exportação de castanha-do-brasil extrativista do Pará, com rastreabilidade por comunidade e controle de aflatoxina por lote.' },
    addresses: [{ zip: '66625-150', street: 'Rodovia Augusto Montenegro', number: '4120', complement: 'Galpão 3', district: 'Parque Verde', city: 'Belém', pickupHours: 'Seg–sex, 7h–17h', loadingFacilities: 'Doca para contêiner 40’, empilhadeira e balança rodoviária' }],
    contacts: [
      { name: 'Marina Tavares', role: 'Diretora comercial', email: 'marina@castanhasdoxingu.example', phone: '+55 91 3245-8810', whatsapp: '+55 91 98120-4417' },
      { name: 'Paulo Nogueira', role: 'Gerente de logística', email: 'logistica@castanhasdoxingu.example', phone: '+55 91 3245-8812', whatsapp: '+55 91 98877-2301' },
    ],
    representatives: [{ fullName: 'Marina Tavares', nationality: 'BR', rg: '4.812.337', rgIssuer: 'PC/PA', birthDate: '1983-07-22', role: 'Sócia-administradora', email: 'marina@castanhasdoxingu.example', phone: '+55 91 98120-4417' }],
    ubos: [{ name: 'Marina Tavares', document: '529.982.247-25', ownershipPct: 60 }],
    tradeRegistrations: { radarDate: '2014-05-12', mapaRegistration: 'PA-01847-2', mapaRegistrationValidity: '2028-05-12', ibamaCtf: '5532871', exportExperienceYears: 11, currentCustomsBroker: 'Guajará Despachos Aduaneiros', notes: 'Exporta para Alemanha, Holanda e Estados Unidos desde 2015.' },
    bankAccounts: [{ bankName: 'Banco do Brasil', bankCode: '001', agency: '3074-2', accountNumber: '48211-7', holderName: 'Castanhas do Xingu Ltda.' }],
    operation: { mainProducts: ['Castanha-do-brasil crua', 'Castanha-do-brasil orgânica'], productionRegions: ['Baixo Amazonas (PA)', 'Calha Norte (PA)'], harvestMonths: ['Jan', 'Fev', 'Mar', 'Abr'], packagingTypes: ['Sacos de 25 kg', 'Big bag', 'Vácuo 10 kg'], mainDestinations: ['DE', 'NL', 'US'], originPorts: ['BRBEL'], annualCapacityTons: 1800, annualExportTons: 1200, avgShipmentValueUsd: 128000, storageCapacityTons: 600, pickupLeadTimeDays: 5 },
    insuranceInfo: { currentInsurer: 'Rio Mar Seguros', claimsDescription: 'Sem sinistros nos últimos 3 anos.' },
    references: [
      { companyName: 'Hanse Trockenfrüchte GmbH', country: 'DE', contactName: 'Jonas Weber', email: 'einkauf@hanse-tf.example', phone: '+49 40 3021-7700', relationshipYears: 6 },
      { companyName: 'Cooperativa Mista Extrativista do Trombetas', country: 'BR', contactName: 'Raimunda Silva', email: 'contato@coop-trombetas.example', phone: '+55 93 3542-1180', relationshipYears: 9 },
    ],
  },
  IMPORTER: {
    company: { tradeName: 'Nordic Nuts', country: 'DE', eori: 'DE811234567000012', registryNumber: 'HRB 148203', registryAuthority: 'Amtsgericht Hamburg', legalForm: 'GmbH', foundedAt: '2011-09-01', businessActivity: 'Importação e distribuição de nozes e frutas secas', website: 'https://nordicnuts.example', description: 'Importadora de nozes para o varejo e a indústria de alimentos no norte da Europa.' },
    addresses: [{ street: 'Großer Grasbrook 14', city: 'Hamburg', region: 'Hamburg', zip: '20457', country: 'DE' }],
    contacts: [
      { name: 'Lars Becker', role: 'Head of Purchasing', email: 'lars.becker@nordicnuts.example', phone: '+49 40 8822-1450', whatsapp: '+49 171 552 0193' },
      { name: 'Anna Schulz', role: 'Logistics Coordinator', email: 'logistics@nordicnuts.example', phone: '+49 40 8822-1462', whatsapp: '+49 160 448 2290' },
    ],
    representatives: [{ fullName: 'Lars Becker', nationality: 'DE', idIssuingCountry: 'DE', role: 'Geschäftsführer', birthDate: '1979-02-14', passportNumber: 'C01X00T47', idExpiry: '2031-02-13', email: 'lars.becker@nordicnuts.example', phone: '+49 40 8822-1450' }],
    ubos: [{ name: 'Lars Becker', nationality: 'DE', residenceCountry: 'DE', ownershipPct: 55 }],
    importRegulatory: { destinationPorts: ['DEHAM', 'NLRTM'], importLicenseNumber: 'DE-HH-IMP-20417', importLicenseExpiry: '2028-12-31', foodSafetyRegistration: 'DE-HH-LMÜ-0882', consigneeName: 'Nordic Nuts GmbH', consigneeTaxId: 'DE811234567', consigneeAddress: 'Großer Grasbrook 14, 20457 Hamburg, Germany', notifyName: 'Nordic Nuts GmbH', notifyAddress: 'Großer Grasbrook 14, 20457 Hamburg, Germany', customsBrokerName: 'Elbe Zollservice GmbH', customsBrokerContact: 'zoll@elbe-zoll.example', deliveryRequirements: 'Entrega no terminal CTA, Hamburgo. Paletes com etiqueta de lote.' },
    bankAccounts: [{ bankName: 'Hamburger Sparkasse', bankCountry: 'DE', currency: 'EUR', accountNumber: 'DE89 2005 0550 1234 5678 90', holderName: 'Nordic Nuts GmbH' }],
    operation: { targetMarkets: ['Alemanha', 'Escandinávia', 'Países Bálticos'], productsOfInterest: ['Castanha-do-brasil crua', 'Castanha-do-brasil orgânica'], annualImportTons: 900, avgOrderValueUsd: 140000, qualityRequirements: 'Aflatoxina total ≤ 4 µg/kg (UE), umidade ≤ 6 %, calibre médio.' },
    credit: { creditRating: 'A (Creditreform)', duns: '31-482-7710', defaultsDescription: 'Sem inadimplência registrada.' },
    references: [
      { companyName: 'Baltic Food Trading AB', country: 'SE', contactName: 'Erik Lund', email: 'erik.lund@balticfood.example', phone: '+46 8 555 120 40' },
      { companyName: 'Elbe Zollservice GmbH', country: 'DE', contactName: 'Mia Hoffmann', email: 'mia.hoffmann@elbe-zoll.example', phone: '+49 40 3008-5510' },
    ],
  },
}

const isPlaceholder = (v: unknown) => typeof v === 'string' && (/^Sample /.test(v) || v === 'Texto de exemplo' || v === 'contato@example.com' || v === 'https://example.com' || v === '+55 91 99999-0000' || v === '2020-05-10' || v === 'tag')

/** Aplica o perfil realista sobre os dados de uma seção (só troca valores de exemplo/vazios). */
export function applyDemoProfile(type: CompanyType, sectionKey: string, data: Record<string, unknown>): Record<string, unknown> {
  const profile = DEMO_PROFILES[type][sectionKey]
  if (!profile) return data
  const seeded = hasPlaceholders(data)
  const merge = (cur: Record<string, unknown>, over: Record<string, unknown>) => {
    const out = { ...cur }
    for (const [k, v] of Object.entries(over)) if (seeded || out[k] === undefined || isPlaceholder(out[k])) out[k] = v
    return out
  }
  if (Array.isArray(profile)) {
    const items = (Array.isArray(data.items) ? data.items : [{}]) as Record<string, unknown>[]
    return { ...data, items: items.map((it, i) => merge(it, profile[i % profile.length]!)) }
  }
  if (seeded && sectionKey === 'tradeRegistrations') return { ...merge(data, profile), hasExportExperience: 'YES' }
  return merge(data, profile)
}

/** Verdadeiro se ainda há valores de exemplo na seção. */
export const hasPlaceholders = (data: unknown): boolean =>
  Array.isArray(data) ? data.some(hasPlaceholders) : data && typeof data === 'object' ? Object.values(data).some(hasPlaceholders) : isPlaceholder(data)
