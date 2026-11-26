import type { Metadata } from 'next'
import Link from 'next/link'
import { Logo } from '@/components/brand/Logo'
import { LocaleSwitch } from '@/components/layout/LocaleSwitch'
import { getT } from '@/lib/i18n-server'
import { LeadForm } from './LeadForm'

export function generateMetadata(): Metadata {
  const { t } = getT()
  return { title: t('prelead.title'), description: t('prelead.subtitle') }
}

/** Pré-cadastro público de importadores (sem login). A equipe analisa em /admin/importers. */
export default function PreRegistrationPage() {
  const { t } = getT()
  return (
    <div className="min-h-screen bg-ink-50">
      <header className="bg-brand-950 text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <Link href="/" aria-label="Amazon Trade">
            <Logo tone="light" className="h-8" />
          </Link>
          <LocaleSwitch tone="light" />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#a9d43f]">{t('prelead.kicker')}</p>
          <h1 className="mt-2 font-display text-2xl font-medium tracking-tight md:text-3xl">{t('prelead.title')}</h1>
          <p className="mt-2 max-w-xl text-sm text-brand-100/85">{t('prelead.subtitle')}</p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        <LeadForm />
      </main>
    </div>
  )
}
