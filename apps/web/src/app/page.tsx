import { Anchor, ArrowRight, Download, BadgeCheck, BadgeDollarSign, Boxes, Calculator, FileCheck2, Flag, Handshake, Landmark, LineChart, Lock, MapPin, PackageCheck, Route, Sailboat, ShieldCheck, Ship, Tags, Truck, Wallet, type LucideIcon } from 'lucide-react'
import { Hind } from 'next/font/google'
import Image from 'next/image'
import Link from 'next/link'
import { getStageDef, MAIN_FLOW, PARTNER_META, tr, type PartnerType } from '@amazon-trade/shared'
import { Logo } from '@/components/brand/Logo'
import { DemoLauncher } from '@/components/demo/DemoProvider'
import { FlagSwitch } from '@/components/layout/FlagSwitch'
import { LocaleSwitch } from '@/components/layout/LocaleSwitch'
import { getT } from '@/lib/i18n-server'

/** Verde de destaque = o mesmo do botão "Log in" do banner. */
const LIME = 'bg-[#a9d43f]'
const GUTTER = 'px-[6%] md:px-[9%]'
/** Banner na fonte da arte (Nirmala UI / Segoe UI, presentes no Windows); fora dele, Hind (humanista de desenho próximo). */
const heroFont = Hind({ subsets: ['latin'], weight: ['300', '400', '700'], variable: '--font-hero', display: 'swap' })
const HERO_FONT = '"Nirmala UI", "Segoe UI", var(--font-hero), system-ui, sans-serif'
const PILL = 'inline-flex items-center whitespace-nowrap rounded-full bg-[#a9cf48] text-[#363432] transition-colors hover:bg-[#bde253]'
/** Vídeo de apresentação servido pelo próprio site (public/video): português para PT, inglês para os demais idiomas. */
const videoFor = (locale: string) => (locale === 'pt' ? 'amazon-trade-pt' : 'amazon-trade-en')
/** Folder (PDF) por idioma: versão vertical para celular, versão em lâminas para desktop (public/folder). */
const folderFor = (locale: string, format: 'mobile' | 'desktop') => `/folder/amazon-trade-${['pt', 'en', 'es'].includes(locale) ? locale : 'en'}-${format}.pdf`
const FOLDER_BTN = `items-center gap-2 ${LIME} px-4 py-2 text-xs font-semibold text-brand-950 hover:bg-[#bde253]`

/** Caminho sinuoso do diagrama (viewBox 1000×430) e posição (%) dos 5 marcos sobre ele. */
const PATH = 'M 0,300 C 50,300 60,300 100,300 C 190,300 200,140 290,140 S 410,300 500,300 S 610,140 710,140 S 810,262 910,262 S 970,262 1000,262'
const NODES = [
  { x: 10, y: 70 },
  { x: 29, y: 33 },
  { x: 50, y: 70 },
  { x: 71, y: 33 },
  { x: 91, y: 61 },
]
const STAGE_ICON: Partial<Record<(typeof MAIN_FLOW)[number], LucideIcon>> = {
  NEGOCIO: Handshake,
  MERCADORIA_PRONTA: Boxes,
  MERCADORIA_PORTO: Anchor,
  MERCADORIA_LIBERADA: PackageCheck,
  PAGAMENTO: BadgeDollarSign,
}

/** Landing pública — banner no layout de referência, demais seções com o mesmo respiro lateral. */
export default function Landing() {
  const { t, locale } = getT()

  const features = [
    { icon: Tags, title: t('landing.feat1.title'), text: t('landing.feat1.text') },
    { icon: FileCheck2, title: t('landing.feat2.title'), text: t('landing.feat2.text') },
    { icon: Route, title: t('landing.feat3.title'), text: t('landing.feat3.text') },
    { icon: Truck, title: t('landing.feat4.title'), text: t('landing.feat4.text') },
    { icon: ShieldCheck, title: t('landing.feat5.title'), text: t('landing.feat5.text') },
    { icon: LineChart, title: t('landing.feat6.title'), text: t('landing.feat6.text') },
  ]
  const steps = [
    { icon: Landmark, title: t('landing.step1.title'), text: t('landing.step1.text') },
    { icon: Calculator, title: t('landing.step2.title'), text: t('landing.step2.text') },
    { icon: Handshake, title: t('landing.step3.title'), text: t('landing.step3.text') },
    { icon: Ship, title: t('landing.step4.title'), text: t('landing.step4.text') },
  ]
  const partners = [
    { img: 'despachante', icon: FileCheck2, name: t('landing.partner.customs'), text: t('landing.partner.customs.text') },
    { img: 'companhia-navegacao', icon: Ship, name: t('landing.partner.ocean'), text: t('landing.partner.ocean.text') },
    { img: 'transportadora', icon: Truck, name: t('landing.partner.land'), text: t('landing.partner.land.text') },
    { img: 'corretora', icon: Wallet, name: t('landing.partner.fx'), text: t('landing.partner.fx.text') },
    { img: 'seguradora', icon: ShieldCheck, name: t('landing.partner.insurance'), text: t('landing.partner.insurance.text') },
  ]
  const stagePartners = (stage: (typeof MAIN_FLOW)[number]) => [...new Set(getStageDef(stage).tasks.map((x) => x.partner).filter(Boolean))] as PartnerType[]

  return (
    <div className="bg-white">
      {/* ------------------------------------------------ banner: layouts de referência (celular 1080×1400, desktop 1600×588); tudo em cqw => escala igual à arte */}
      <section className={`${heroFont.variable} relative isolate overflow-hidden bg-[#02260f] text-white`} style={{ fontFamily: HERO_FONT }}>
        {/* celular: fundo 1543×2000 com a faixa de castanhas e os selos já na arte */}
        <div className="relative aspect-[1543/2000] md:hidden" style={{ containerType: 'inline-size' }}>
          <Image src="/img/hero-mobile.jpg" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
          <header className="absolute inset-x-[6.3cqw] top-[6.4cqw] flex items-center justify-between">
            <Link href="/" aria-label="Amazon Trade">
              <Logo tone="light" className="h-[7.2cqw]" />
            </Link>
            <div className="flex items-center gap-[2.7cqw]">
              <FlagSwitch className="gap-[2.2cqw]" flagClassName="h-[4.45cqw] w-[4.45cqw] min-h-5 min-w-5" />
              <Link href="/login" className={`${PILL} h-[4.25cqw] min-h-6 w-[12.9cqw] min-w-16 justify-center gap-[1.2cqw] text-[max(2.75cqw,11px)]`}>
                <span className="h-[1.3cqw] min-h-1.5 w-[1.3cqw] min-w-1.5 rounded-full bg-[#363432]" /> {t('landing.login')}
              </Link>
            </div>
          </header>
          <div className="absolute inset-x-[14cqw] top-[27.7cqw] text-center">
            <h1 className="text-[7.8cqw] font-bold leading-[1.02]">{t('landing.hero.title')}</h1>
            <div className="mt-[3.91cqw] text-[4.07cqw] font-light leading-[1.25]">
              <p>{t('landing.hero.line1')}</p>
              <p>{t('landing.hero.line2')}</p>
            </div>
            <p className="mt-[2.52cqw] text-[3.1cqw] font-light leading-[1.22]">{t('landing.hero.line3')}</p>
          </div>
          <div className="absolute inset-x-[15.2cqw] top-[97.7cqw] grid grid-cols-2 gap-[4.6cqw] text-[3.17cqw] font-light">
            <Link href="/pre-cadastro" className="grid h-[8.4cqw] place-items-center border-[0.2cqw] border-[#c0e2b9] text-[#c0e2b9] transition-colors hover:bg-[#c0e2b9]/10">{t('landing.cta.importer')}</Link>
            <Link href="/register?type=EXPORTER" className="grid h-[8.4cqw] place-items-center bg-[#c3e2ae] text-[#0b3d1d] transition-colors hover:bg-[#d3edc2]">{t('landing.cta.exporter')}</Link>
          </div>
          <p className="absolute inset-x-0 top-[114.6cqw] text-center text-[max(1.62cqw,9px)] text-[#a9cf6e]">{t('landing.integrated')}</p>
        </div>

        {/* desktop: fundo 2000×736 com a colagem e os selos já na arte */}
        <div className="relative hidden aspect-[2000/736] md:block" style={{ containerType: 'inline-size' }}>
          <Image src="/img/hero-desktop.jpg" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
          <header className="absolute left-[9cqw] right-[9.5cqw] top-[1.94cqw] flex items-start justify-between">
            <Link href="/" aria-label="Amazon Trade">
              <Logo tone="light" className="h-[2.05cqw] min-h-7" />
            </Link>
            <div className="flex items-center gap-[0.75cqw]">
              <FlagSwitch className="gap-[0.42cqw]" flagClassName="h-[1.22cqw] w-[1.22cqw] min-h-5 min-w-5" />
              <Link href="/login" className={`${PILL} h-[1.25cqw] min-h-5 w-[3.94cqw] min-w-[52px] justify-center gap-[0.38cqw] text-[max(0.84cqw,11px)]`}>
                <span className="h-[0.42cqw] min-h-1.5 w-[0.42cqw] min-w-1.5 rounded-full bg-[#363432]" /> {t('landing.login')}
              </Link>
            </div>
          </header>
          <div className="absolute left-[8.95cqw] top-[9.47cqw] max-w-[40cqw]">
            <h1 className="text-[3.92cqw] font-bold leading-[1.02]">{t('landing.hero.title')}</h1>
            <div className="mt-[1.73cqw] text-[1.57cqw] font-light leading-[1.39]">
              <p>{t('landing.hero.line1')}</p>
              <p>{t('landing.hero.line2')}</p>
            </div>
            <p className="mt-[1.96cqw] text-[max(1.195cqw,11px)] font-light">{t('landing.hero.line3')}</p>
          </div>
          <p className="absolute left-[8.9cqw] top-[29.2cqw] text-[max(1.08cqw,10px)] text-[#aad46e]">{t('landing.integrated')}</p>
        </div>
      </section>

      {/* ------------------------------------------------ recursos */}
      <section id="recursos" className={`${GUTTER} py-12 md:py-16`}>
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">{t('landing.feat.kicker')}</p>
          <h2 className="mt-2 font-display text-xl font-medium tracking-tight text-ink-900 md:text-2xl">{t('landing.feat.title')}</h2>
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 sm:gap-px sm:border sm:border-ink-200 sm:bg-ink-200 lg:grid-cols-3">
          {features.map((f) => (
            <article key={f.title} className="border border-ink-200 bg-white p-5 transition-colors hover:bg-brand-50/60 sm:border-0">
              <span className={`grid h-9 w-9 place-items-center ${LIME} text-brand-950`}>
                <f.icon className="h-4 w-4" />
              </span>
              <h3 className="mt-4 text-sm font-semibold text-ink-900">{f.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ como funciona + vídeo */}
      <section id="como-funciona" className="bg-brand-950 text-white">
        <div className={`${GUTTER} py-12 md:py-16`}>
          <div className="mx-auto max-w-xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#a9d43f]">{t('landing.how.kicker')}</p>
            <h2 className="mt-2 font-display text-xl font-medium tracking-tight md:text-2xl">{t('landing.how.title')}</h2>
            <p className="mt-2 text-sm text-brand-100/80">{t('landing.how.subtitle')}</p>
          </div>
          <div className="relative mx-auto mt-8 aspect-video w-full max-w-2xl shadow-2xl ring-1 ring-white/15">
            <video
              key={videoFor(locale)}
              src={`/video/${videoFor(locale)}.mp4`}
              poster={`/video/${videoFor(locale)}.jpg`}
              title="Amazon Trade"
              controls
              playsInline
              preload="none"
              controlsList="nodownload"
              className="absolute inset-0 h-full w-full bg-black object-contain"
            />
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a href={folderFor(locale, 'mobile')} target="_blank" rel="noopener" className={`inline-flex ${FOLDER_BTN} md:hidden`}>
              <Download className="h-4 w-4" /> {t('landing.folder')}
            </a>
            <a href={folderFor(locale, 'desktop')} target="_blank" rel="noopener" className={`hidden ${FOLDER_BTN} md:inline-flex`}>
              <Download className="h-4 w-4" /> {t('landing.folder')}
            </a>
            <DemoLauncher label={t('landing.demo')} className="inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/10 px-4 py-2 font-display text-xs font-medium text-white transition-colors hover:bg-white/20" />
          </div>
          <ol className="mt-10 grid gap-px bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="relative bg-brand-950/90 p-5">
                <span className="absolute right-4 top-3 font-display text-4xl font-light text-white/10">{i + 1}</span>
                <span className={`grid h-9 w-9 place-items-center ${LIME} text-brand-950`}><s.icon className="h-4 w-4" /></span>
                <h3 className="mt-4 text-sm font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-brand-100/75">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ para quem (cards compactos, imagem até a borda) */}
      <section id="para-quem" className={`bg-brand-50 ${GUTTER} py-10 md:py-14`}>
        <div className="grid gap-6 lg:grid-cols-2">
          {[
            { img: 'exportador', title: t('landing.exporter.title'), text: t('landing.exporter.text'), items: [t('landing.exporter.i1'), t('landing.exporter.i2'), t('landing.exporter.i3')], cta: t('landing.cta.exporter'), href: '/register?type=EXPORTER' },
            { img: 'importador', title: t('landing.importer.title'), text: t('landing.importer.text'), items: [t('landing.importer.i1'), t('landing.importer.i2'), t('landing.importer.i3')], cta: t('landing.cta.prelead'), href: '/pre-cadastro', alt: { label: t('landing.cta.fullAccount'), href: '/register?type=IMPORTER' } },
          ].map((c) => (
            <article key={c.img} className="flex flex-col overflow-hidden border border-brand-100 bg-white sm:flex-row">
              <div className="relative h-36 shrink-0 overflow-hidden sm:h-auto sm:w-[34%]">
                <Image src={`/img/${c.img}.webp`} alt="" fill sizes="(min-width:1024px) 20vw, 100vw" className="origin-top scale-[1.3] object-cover object-top" />
              </div>
              <div className="flex-1 p-5">
                <h3 className="font-display text-lg font-medium text-ink-900">{c.title}</h3>
                <p className="mt-1 text-[13px] text-ink-600">{c.text}</p>
                <ul className="mt-3 space-y-1.5">
                  {c.items.map((i) => (
                    <li key={i} className="flex gap-2 text-xs leading-snug text-ink-700">
                      <BadgeCheck className="mt-px h-4 w-4 shrink-0 text-brand-600" />
                      {i}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link href={c.href} className={`inline-flex items-center gap-2 ${LIME} px-3.5 py-1.5 text-xs font-semibold text-brand-950 hover:bg-[#bde253]`}>
                    {c.cta} <ArrowRight className="h-4 w-4" />
                  </Link>
                  {'alt' in c && c.alt && <Link href={c.alt.href} className="text-xs font-semibold text-brand-700 hover:underline">{c.alt.label}</Link>}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ parceiros */}
      <section id="parceiros" className={`${GUTTER} py-12 md:py-16`}>
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">{t('landing.partners.kicker')}</p>
          <h2 className="mt-2 font-display text-xl font-medium tracking-tight text-ink-900 md:text-2xl">{t('landing.partners.title')}</h2>
          <p className="mt-2 text-sm text-ink-600">{t('landing.partners.subtitle')}</p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {partners.map((p) => (
            <article key={p.name} className="group overflow-hidden border border-ink-200 bg-white transition-shadow hover:shadow-pop">
              <div className="relative h-28 overflow-hidden bg-brand-900">
                <Image src={`/img/${p.img}.webp`} alt="" fill sizes="(min-width:1024px) 18vw, 50vw" className="origin-top scale-[1.25] object-cover object-top opacity-85 transition-transform duration-500 group-hover:scale-[1.35]" />
                <div className="absolute inset-0 bg-brand-900/25" />
                <span className={`absolute bottom-0 left-0 grid h-8 w-8 place-items-center ${LIME} text-brand-950`}>
                  <p.icon className="h-4 w-4" />
                </span>
              </div>
              <div className="p-3.5">
                <h3 className="text-[13px] font-semibold text-ink-900">{p.name}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-600">{p.text}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-5 flex items-center gap-2 text-xs text-ink-500">
          <Lock className="h-4 w-4" /> {t('landing.partners.privacy')}
        </p>
      </section>

      {/* ------------------------------------------------ processo: caminho (path) das etapas */}
      <section id="processo" className="bg-brand-950 py-20 text-white md:py-28">
        <div className={GUTTER}>
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#a9d43f]">{t('landing.process.kicker')}</p>
            <h2 className="mt-2 font-display text-xl font-medium tracking-tight md:text-2xl">{t('landing.process.title')}</h2>
            <p className="mt-2 text-sm text-brand-100/80">{t('landing.process.subtitle')}</p>
          </div>

          {/* caminho ilustrado (desktop) */}
          <div className="relative mt-6 hidden aspect-[1000/430] md:block">
            <div aria-hidden className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(#a9d43f_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_75%)]" />
            <svg viewBox="0 0 1000 430" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
              <path d={PATH} fill="none" stroke="rgba(169,212,63,0.10)" strokeWidth="34" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={PATH} fill="none" stroke="rgba(169,212,63,0.28)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={PATH} fill="none" stroke="#a9d43f" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 11" vectorEffect="non-scaling-stroke" />
            </svg>

            <span className="absolute left-[2.5%] top-[69%] -translate-x-1/2 -translate-y-full text-[#a9d43f]"><MapPin className="h-6 w-6" /></span>
            <span className="absolute left-[97.5%] top-[53%] -translate-x-1/2 -translate-y-full text-[#a9d43f]"><Flag className="h-6 w-6" /></span>
            {[
              { Icon: Truck, x: 19, y: 54 },
              { Icon: Ship, x: 60, y: 54 },
              { Icon: Sailboat, x: 81, y: 44 },
            ].map(({ Icon, x, y }, i) => (
              <span key={i} className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-brand-900 text-brand-100/70 ring-1 ring-white/15" style={{ left: `${x}%`, top: `${y}%` }}>
                <Icon className="h-4 w-4" />
              </span>
            ))}

            {MAIN_FLOW.map((stage, i) => {
              const def = getStageDef(stage)
              const pt = NODES[i]!
              const Icon = STAGE_ICON[stage]!
              const above = pt.y < 50
              return (
                <div key={stage}>
                  <div className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pt.x}%`, top: `${pt.y}%` }}>
                    <span className="absolute -inset-3 rounded-full bg-[#a9d43f]/15" />
                    <span className={`relative grid h-16 w-16 place-items-center rounded-full ${i === MAIN_FLOW.length - 1 ? 'bg-white' : LIME} text-brand-950 shadow-[0_0_0_5px_#07201a,0_0_0_6px_rgba(169,212,63,0.5)]`}>
                      <Icon className="h-7 w-7" />
                    </span>
                    <span className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-brand-950 font-display text-[11px] font-semibold text-[#a9d43f] ring-1 ring-[#a9d43f]/60">{i + 1}</span>
                  </div>
                  <div className="absolute w-[19%] -translate-x-1/2 text-center" style={{ left: `${pt.x}%`, top: `${pt.y}%`, transform: `translate(-50%, ${above ? 'calc(-100% - 52px)' : '52px'})` }}>
                    <h3 className="font-display text-sm font-medium">{tr(def.title, locale)}</h3>
                    <p className="mt-1 text-[11px] leading-snug text-brand-100/65">{tr(def.description, locale)}</p>
                    <div className="mt-2 flex flex-wrap justify-center gap-1">
                      {stagePartners(stage).slice(0, 3).map((p) => (
                        <span key={p} className="border border-white/20 px-1.5 py-px text-[10px] text-brand-100/80">{tr(PARTNER_META[p].label, locale)}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* versão vertical (mobile): o mesmo caminho pontilhado, de cima para baixo */}
          <div className="relative mt-10 md:hidden">
            <div aria-hidden className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(#a9d43f_1px,transparent_1px)] [background-size:20px_20px] [mask-image:linear-gradient(to_bottom,transparent,black_12%,black_88%,transparent)]" />
            {/* trilho: faixa larga suave + linha + pontilhado, como no desktop */}
            <div aria-hidden className="absolute bottom-8 left-[27px] top-8 w-[26px] -translate-x-1/2 rounded-full bg-[#a9d43f]/10" />
            <div aria-hidden className="absolute bottom-8 left-[27px] top-8 w-px -translate-x-1/2 bg-[#a9d43f]/30" />
            <div aria-hidden className="absolute bottom-8 left-[27px] top-8 w-[3px] -translate-x-1/2 [background-image:radial-gradient(circle,#a9d43f_1.4px,transparent_1.6px)] [background-size:3px_12px] [background-repeat:repeat-y]" />

            <span aria-hidden className="relative z-10 ml-[15px] block w-6 text-[#a9d43f]"><MapPin className="h-6 w-6" /></span>
            <ol className="relative mt-4 space-y-6">
              {MAIN_FLOW.map((stage, i) => {
                const def = getStageDef(stage)
                const Icon = STAGE_ICON[stage]!
                const last = i === MAIN_FLOW.length - 1
                const Between = [Truck, Ship, Sailboat][i]
                return (
                  <li key={stage} className="relative">
                    <div className="flex gap-4">
                      <div className="relative z-10 shrink-0">
                        <span className="absolute -inset-2 rounded-full bg-[#a9d43f]/15" />
                        <span className={`relative grid h-14 w-14 place-items-center rounded-full ${last ? 'bg-white' : LIME} text-brand-950 shadow-[0_0_0_4px_#07201a,0_0_0_5px_rgba(169,212,63,0.5)]`}>
                          <Icon className="h-6 w-6" />
                        </span>
                        <span className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-brand-950 font-display text-[11px] font-semibold text-[#a9d43f] ring-1 ring-[#a9d43f]/60">{i + 1}</span>
                      </div>
                      <div className="min-w-0 flex-1 border border-white/10 bg-white/[0.04] p-4">
                        <h3 className="font-display text-sm font-medium">{tr(def.title, locale)}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-brand-100/70">{tr(def.description, locale)}</p>
                        {stagePartners(stage).length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1">
                            {stagePartners(stage).slice(0, 3).map((p) => (
                              <span key={p} className="border border-white/20 px-1.5 py-px text-[10px] text-brand-100/80">{tr(PARTNER_META[p].label, locale)}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    {Between && (
                      <span aria-hidden className="relative z-10 ml-[13px] mt-3 grid h-7 w-7 place-items-center rounded-full bg-brand-900 text-brand-100/70 ring-1 ring-white/15">
                        <Between className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </li>
                )
              })}
            </ol>
            <span aria-hidden className="relative z-10 ml-[15px] mt-4 block w-6 text-[#a9d43f]"><Flag className="h-6 w-6" /></span>
          </div>

          {/* ramificações de exceção */}
          <div className="relative mt-8 md:mx-[10%] md:mt-20">
            <div className="grid gap-4 md:grid-cols-2">
              {(['NAO_PAGAMENTO', 'MERCADORIA_RECUSADA'] as const).map((stage) => {
                const def = getStageDef(stage)
                return (
                  <div key={stage} className="border border-dashed border-[#a9d43f]/50 bg-white/5 p-4">
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#a9d43f]">
                      <ShieldCheck className="h-4 w-4" /> {t('landing.process.exception')}
                    </p>
                    <h3 className="mt-1.5 font-display text-sm font-medium">{tr(def.title, locale)}</h3>
                    <p className="mt-1 text-[11px] leading-relaxed text-brand-100/70">{tr(def.description, locale)}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ CTA + rodapé */}
      <section className={`bg-brand-700 ${GUTTER} py-9 text-white`}>
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <h2 className="font-display text-lg font-medium tracking-tight md:text-xl">{t('landing.final.title')}</h2>
            <p className="mt-1 text-sm text-brand-50/90">{t('landing.final.text')}</p>
          </div>
          <Link href="/register" className={`inline-flex items-center gap-2 ${LIME} px-5 py-2 text-sm font-semibold text-brand-950 hover:bg-[#bde253]`}>
            {t('landing.register')} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="bg-brand-950 text-brand-100/80">
        <div className={`${GUTTER} flex flex-col gap-6 py-7 md:flex-row md:items-center md:justify-between`}>
          <div>
            <Logo tone="light" className="h-7" />
            <p className="mt-2 max-w-sm text-[11px] leading-relaxed">{t('landing.footer.about')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs md:gap-5">
            <Link href="/login" className="whitespace-nowrap border border-white/20 px-3 py-2 hover:text-white md:border-0 md:p-0">{t('landing.login')}</Link>
            <Link href="/register" className="whitespace-nowrap border border-white/20 px-3 py-2 hover:text-white md:border-0 md:p-0">{t('landing.register')}</Link>
            <Link href="/pre-cadastro" className="whitespace-nowrap border border-white/20 px-3 py-2 hover:text-white md:border-0 md:p-0">{t('landing.footer.prelead')}</Link>
            <a href={folderFor(locale, 'mobile')} target="_blank" rel="noopener" className="whitespace-nowrap border border-white/20 px-3 py-2 hover:text-white md:hidden">{t('landing.folder')}</a>
            <a href={folderFor(locale, 'desktop')} target="_blank" rel="noopener" className="hidden whitespace-nowrap hover:text-white md:inline">{t('landing.folder')}</a>
            <LocaleSwitch tone="light" className="w-full whitespace-nowrap pt-2 md:w-auto md:pt-0" />
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-brand-100/50">© {new Date().getFullYear()} Amazon Trade</div>
      </footer>
    </div>
  )
}
