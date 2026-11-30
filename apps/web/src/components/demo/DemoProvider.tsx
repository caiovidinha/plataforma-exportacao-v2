'use client'
import { useQueryClient } from '@tanstack/react-query'
import { Pause, Play, Rabbit, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { STAGE_DEFS, tr } from '@amazon-trade/shared'
import { FLAGS } from '@/components/layout/FlagSwitch'
import { api } from '@/lib/api'
import { translate, type Locale } from '@/lib/i18n-core'
import { runScenario, type DemoCtl, type DemoWorld } from './scenario'
import { CAPTIONS, CHAPTERS, UI, type Cap, type CaptionKey } from './texts'

type Phase = 'idle' | 'picker' | 'preparing' | 'running' | 'done' | 'error'
interface ActorCard {
  who: 'IMPORTER' | 'EXPORTER' | 'BROKER'
  name: string
  company: string
}
interface DemoState {
  phase: Phase
  lang: Locale
  chapter: number
  caption: Cap | null
  card: ActorCard | null
  paused: boolean
  fast: boolean
  preview: string | null
}

interface DemoApi {
  open: () => void
}
const DemoContext = createContext<DemoApi>({ open: () => undefined })
export const useDemo = () => useContext(DemoContext)

class Abort extends Error {}

/** Espaço do balão de explicação na parte de baixo da tela (o destaque e a rolagem respeitam). */
const CAPTION_SPACE = 190

/** Altura dos cabeçalhos fixos/grudados no topo (nada é destacado ou posicionado por baixo deles). */
function topInset() {
  let inset = 0
  for (const h of document.querySelectorAll('header')) {
    const pos = getComputedStyle(h).position
    if (pos !== 'sticky' && pos !== 'fixed') continue
    const r = h.getBoundingClientRect()
    if (r.top <= 1 && r.bottom > 0 && r.height < window.innerHeight / 3) inset = Math.max(inset, r.bottom)
  }
  return inset
}
const ABORT = new Abort('demo_aborted')

const LANGS: { code: Locale; label: string }[] = [
  { code: 'pt', label: 'Português' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
]

/** Seta o valor de um input/select controlado pelo React (o setter nativo + evento sintético). */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = Object.getPrototypeOf(el) as object
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

/**
 * Modo demonstração: um "usuário fantasma" percorre a plataforma de verdade (contas de demonstração no staging),
 * com cursor animado, destaque do que está sendo feito e um balão explicando cada passo.
 */
export function DemoProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const qc = useQueryClient()
  const [state, setState] = useState<DemoState>({ phase: 'idle', lang: 'pt', chapter: -1, caption: null, card: null, paused: false, fast: false, preview: null })
  const patch = useCallback((p: Partial<DemoState>) => setState((s) => ({ ...s, ...p })), [])

  const run = useRef({ id: 0, aborted: false, paused: false, fast: false })
  const cursorRef = useRef<HTMLDivElement>(null)
  const rippleRef = useRef<HTMLSpanElement>(null)
  const spotRef = useRef<HTMLDivElement>(null)
  const spotTarget = useRef<Element | null>(null)
  const cursorPos = useRef({ x: -100, y: -100 })

  /**
   * O destaque segue o elemento quadro a quadro (sem atraso). Quando o alvo muda, some e só reaparece
   * depois que a rolagem/layout assentam, já no lugar certo — nunca atravessa a tela atrás do alvo.
   */
  useEffect(() => {
    let raf = 0
    const st = { el: null as Element | null, last: '', stable: 0, shown: false }
    const hide = (box: HTMLDivElement) => {
      box.style.opacity = '0'
      st.shown = false
    }
    const tick = () => {
      const box = spotRef.current
      const el = spotTarget.current
      if (box) {
        if (el !== st.el) {
          st.el = el
          st.last = ''
          st.stable = 0
          hide(box)
        }
        if (!el || !el.isConnected) hide(box)
        else {
          const r = el.getBoundingClientRect()
          const pad = 8
          const inset = topInset()
          const top = Math.max(r.top - pad, inset + 4)
          const left = Math.max(r.left - pad, 4)
          const bottom = Math.min(r.bottom + pad, window.innerHeight - 4)
          const right = Math.min(r.right + pad, window.innerWidth - 4)
          const key = [top, left, bottom, right].map(Math.round).join('|')
          const place = () => {
            box.style.transform = `translate(${left}px, ${top}px)`
            box.style.width = `${right - left}px`
            box.style.height = `${bottom - top}px`
          }
          if (bottom - top < 28 || right - left < 28) hide(box)
          else if (st.shown) place()
          else {
            st.stable = key === st.last ? st.stable + 1 : 0
            st.last = key
            if (st.stable >= 6) {
              place()
              box.style.opacity = '1'
              st.shown = true
            }
          }
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // ------------------------------------------------------------------ primitivas
  const guard = useCallback((id: number) => {
    if (run.current.aborted || run.current.id !== id) throw ABORT
  }, [])

  const makeCtl = useCallback(
    (id: number, lang: Locale): DemoCtl => {
      const wait = async (ms: number) => {
        let left = ms
        while (left > 0) {
          guard(id)
          const step = 100
          await new Promise((r) => setTimeout(r, step))
          if (!run.current.paused) left -= run.current.fast ? step * 1.8 : step
        }
        guard(id)
      }
      const find = async <T extends Element>(fn: () => T | null | undefined, timeoutMs = 15000) => {
        const start = Date.now()
        for (;;) {
          guard(id)
          const el = fn()
          if (el) return el
          if (Date.now() - start > timeoutMs) throw new Error(`demo_timeout: ${fn.toString().slice(0, 120)}`)
          await new Promise((r) => setTimeout(r, 120))
        }
      }
      const moveCursor = async (el: Element) => {
        const r = el.getBoundingClientRect()
        const x = r.left + Math.min(r.width / 2, 60)
        const y = r.top + r.height / 2
        const c = cursorRef.current
        if (c) {
          c.style.opacity = '1'
          c.style.transform = `translate(${x}px, ${y}px)`
        }
        cursorPos.current = { x, y }
        await wait(700)
      }
      /** Espera a rolagem parar de verdade (rolagens longas passam de 1 s). */
      const settle = async () => {
        let last = -1
        let same = 0
        for (let i = 0; i < 40 && same < 3; i++) {
          await wait(70)
          same = Math.abs(window.scrollY - last) < 1 ? same + 1 : 0
          last = window.scrollY
        }
      }
      /** Centraliza o elemento entre o cabeçalho fixo e o balão; se for alto demais, alinha pelo topo. */
      const scrollTo = async (el: Element) => {
        const inset = topInset() + 16
        const limit = window.innerHeight - CAPTION_SPACE
        const avail = limit - inset
        const r = el.getBoundingClientRect()
        const tall = r.height > avail
        const ok = tall ? r.top >= inset && r.top <= inset + 60 : r.top >= inset && r.bottom <= limit
        if (ok) return
        const target = window.scrollY + r.top - inset - (tall ? 0 : (avail - r.height) / 2)
        window.scrollTo({ top: Math.max(target, 0), behavior: 'smooth' })
        await settle()
      }
      const ripple = () => {
        const rp = rippleRef.current
        if (!rp) return
        rp.classList.remove('demo-ripple')
        void rp.offsetWidth
        rp.classList.add('demo-ripple')
      }
      const say = async (key: CaptionKey, el?: Element | null, holdMs?: number) => {
        const cap = CAPTIONS[key][lang]
        if (el) await scrollTo(el)
        patch({ caption: cap })
        spotTarget.current = el ?? null
        await wait(holdMs ?? Math.min(Math.max(cap.text.length * 62, 4200), 9500))
      }
      return {
        t: (key) => translate(lang, key),
        task: (key) => {
          const def = STAGE_DEFS.flatMap((s) => s.tasks).find((x) => x.key === key)
          return def ? tr(def.title, lang) : key
        },
        chapter: (i) => patch({ chapter: i }),
        say,
        show: (key, el) => {
          patch({ caption: CAPTIONS[key][lang] })
          spotTarget.current = el ?? null
        },
        spot: (el) => {
          spotTarget.current = el
        },
        wait,
        find,
        scrollTo,
        goto: async (path) => {
          guard(id)
          const [p] = path.split('?')
          if (location.pathname !== p) {
            spotTarget.current = null
            router.push(path)
            await find(() => (location.pathname === p ? document.body : null), 20000)
          }
          window.scrollTo({ top: 0 })
          await wait(900)
        },
        click: async (el) => {
          await scrollTo(el)
          await moveCursor(el)
          ripple()
          await wait(180)
          ;(el as HTMLElement).click()
          await wait(450)
        },
        point: async (el) => {
          await scrollTo(el)
          await moveCursor(el)
          ripple()
          await wait(500)
        },
        preview: async (path) => {
          guard(id)
          const res = await fetch(`/api${path}`, { credentials: 'same-origin' })
          if (!res.ok) throw new Error(`preview_failed ${res.status}`)
          const url = URL.createObjectURL(await res.blob())
          if (cursorRef.current) cursorRef.current.style.opacity = '0'
          setState((st) => {
            if (st.preview) URL.revokeObjectURL(st.preview)
            return { ...st, preview: url }
          })
          await wait(900)
        },
        closePreview: () =>
          setState((st) => {
            if (st.preview) URL.revokeObjectURL(st.preview)
            return { ...st, preview: null }
          }),
        type: async (el, text) => {
          await scrollTo(el)
          await moveCursor(el)
          ripple()
          el.focus()
          setNativeValue(el, '')
          let v = ''
          for (const ch of text) {
            v += ch
            setNativeValue(el, v)
            await wait(text.length > 20 ? 28 : 75)
          }
          await wait(250)
        },
        choose: async (el, value) => {
          await scrollTo(el)
          await moveCursor(el)
          ripple()
          setNativeValue(el, value)
          await wait(500)
        },
        actor: async (who, name, company) => {
          spotTarget.current = null
          patch({ card: { who, name, company } })
          const t0 = Date.now()
          if (who !== 'BROKER') {
            await api('/demo/session', { method: 'POST', body: { actor: who } })
            qc.clear()
          }
          await wait(Math.max(2600 - (Date.now() - t0), 600))
          patch({ card: null })
          await wait(300)
        },
        api: async (path, body) => {
          guard(id)
          const r = await api(path, { method: 'POST', body: body ?? {} })
          guard(id)
          return r as never
        },
        get: async (path) => {
          guard(id)
          return (await api(path)) as never
        },
        refresh: async () => {
          await qc.invalidateQueries()
          await wait(500)
        },
      }
    },
    [guard, patch, qc, router],
  )

  const cleanup = useCallback(() => {
    setState((st) => {
      if (st.preview) URL.revokeObjectURL(st.preview)
      return { ...st, preview: null }
    })
    spotTarget.current = null
    if (cursorRef.current) cursorRef.current.style.opacity = '0'
  }, [])

  const start = useCallback(
    async (lang: Locale) => {
      const id = run.current.id + 1
      run.current = { id, aborted: false, paused: false, fast: run.current.fast }
      document.cookie = `locale=${lang}; path=/; max-age=31536000; samesite=lax`
      patch({ phase: 'preparing', lang, chapter: -1, caption: null, card: null, paused: false, preview: null })
      try {
        const world = await api<DemoWorld>('/demo/prepare', { method: 'POST' })
        router.refresh()
        patch({ phase: 'running' })
        await runScenario(makeCtl(id, lang), world)
        cleanup()
        patch({ phase: 'done', caption: null })
      } catch (e) {
        cleanup()
        if (e instanceof Abort) return
        console.error('[demo]', e)
        patch({ phase: 'error', caption: null, card: null })
      }
    },
    [cleanup, makeCtl, patch, router],
  )

  const exit = useCallback(async () => {
    run.current.aborted = true
    cleanup()
    patch({ phase: 'idle', caption: null, card: null })
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
    qc.clear()
    router.push('/')
    router.refresh()
  }, [cleanup, patch, qc, router])

  const togglePause = () => {
    run.current.paused = !run.current.paused
    patch({ paused: run.current.paused })
  }
  const toggleFast = () => {
    run.current.fast = !run.current.fast
    patch({ fast: run.current.fast })
  }

  useEffect(() => {
    const on = state.phase === 'preparing' || state.phase === 'running'
    if (on) document.documentElement.setAttribute('data-demo', '')
    else document.documentElement.removeAttribute('data-demo')
  }, [state.phase])

  const ctx = useMemo<DemoApi>(() => ({ open: () => patch({ phase: 'picker' }) }), [patch])
  const ui = UI[state.lang]
  const active = state.phase === 'preparing' || state.phase === 'running'

  return (
    <DemoContext.Provider value={ctx}>
      {children}

      {/* bloqueia cliques do visitante enquanto o tour roda (as ações do tour são programáticas) */}
      {active && <div className="fixed inset-0 z-[60] cursor-default" style={{ pointerEvents: 'auto' }} aria-hidden />}

      <div
        ref={spotRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-[61] rounded-xl border-2 border-[#a9d43f] opacity-0 transition-opacity duration-300 ease-out"
        style={{ boxShadow: '0 0 0 9999px rgba(6, 26, 15, 0.32), 0 0 24px rgba(169, 212, 63, 0.55)' }}
      />

      <div ref={cursorRef} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[80] opacity-0 transition-[transform,opacity] duration-700 ease-[cubic-bezier(.2,.8,.2,1)]" style={{ transform: 'translate(-100px,-100px)' }}>
        <span ref={rippleRef} className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-[#a9d43f]/70 opacity-0" />
        <svg width="26" height="30" viewBox="0 0 26 30" className="relative drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]">
          <path d="M2 2 L2 24 L8 18.5 L12.5 28 L16.5 26.2 L12 17 L20 17 Z" fill="#ffffff" stroke="#0f2a1c" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      </div>

      {state.preview && (
        <div className="fixed inset-0 z-[66] flex items-start justify-center bg-[#06190f]/60 px-4 pb-40 pt-6 backdrop-blur-sm animate-fade-in" style={{ pointerEvents: 'auto' }}>
          <iframe title="PDF" src={`${state.preview}#toolbar=0&navpanes=0&view=FitH`} className="h-full w-full max-w-4xl rounded-xl bg-white shadow-2xl" />
        </div>
      )}

      {/* balão do passo */}
      {(active || state.caption) && state.phase !== 'done' && state.phase !== 'error' && (
        <div className="fixed inset-x-0 bottom-4 z-[70] flex justify-center px-4" style={{ pointerEvents: 'none' }}>
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-[#0f2a1c]/95 text-white shadow-2xl ring-1 ring-white/10 backdrop-blur" style={{ pointerEvents: 'auto' }}>
            <div className="h-1 bg-white/10">
              <div className="h-full bg-[#a9d43f] transition-all duration-700" style={{ width: `${(Math.max(state.chapter + 1, 0) / CHAPTERS[state.lang].length) * 100}%` }} />
            </div>
            <div className="flex items-start gap-4 p-4 sm:p-5">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#a9d43f]">
                  {state.phase === 'preparing' ? ui.preparing : state.chapter < 0 ? 'Amazon Trade' : `${ui.step.replace('{n}', String(state.chapter + 1)).replace('{total}', String(CHAPTERS[state.lang].length))} · ${CHAPTERS[state.lang][state.chapter]}`}
                </p>
                {state.caption && (
                  <div key={state.caption.title} className="animate-fade-in">
                    <p className="mt-1 text-base font-semibold sm:text-lg">{state.caption.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-white/85">{state.caption.text}</p>
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" onClick={toggleFast} title={ui.faster} aria-pressed={state.fast} className={`rounded-lg p-2 transition-colors hover:bg-white/10 ${state.fast ? 'text-[#a9d43f]' : 'text-white/70'}`}>
                  <Rabbit className="h-4 w-4" />
                </button>
                <button type="button" onClick={togglePause} title={state.paused ? ui.resume : ui.pause} className="rounded-lg p-2 text-white/80 transition-colors hover:bg-white/10">
                  {state.paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button type="button" onClick={exit} title={ui.exit} className="rounded-lg p-2 text-white/80 transition-colors hover:bg-white/10">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* troca de perfil */}
      {state.card && (
        <div className="fixed inset-0 z-[75] grid place-items-center bg-[#06190f]/55 backdrop-blur-sm animate-fade-in" style={{ pointerEvents: 'auto' }}>
          <div className="mx-4 w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#1b6145] text-xl font-semibold text-white">
              {state.card.name
                .split(' ')
                .map((w) => w[0])
                .slice(0, 2)
                .join('')}
            </div>
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-[#1b6145]">{state.card.who === 'IMPORTER' ? ui.importer : state.card.who === 'EXPORTER' ? ui.exporter : ui.broker}</p>
            <p className="mt-1 text-lg font-semibold text-ink-900">{state.card.name}</p>
            {state.card.company !== state.card.name && <p className="text-sm text-ink-500">{state.card.company}</p>}
          </div>
        </div>
      )}

      {/* escolha de idioma / fim / erro */}
      {(state.phase === 'picker' || state.phase === 'done' || state.phase === 'error') && (
        <div className="fixed inset-0 z-[75] grid place-items-center bg-[#06190f]/55 p-4 backdrop-blur-sm" style={{ pointerEvents: 'auto' }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-fade-in">
            {state.phase === 'picker' ? (
              <>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1b6145]">Amazon Trade</p>
                <h2 className="mt-1 text-xl font-semibold text-ink-900">{ui.pickTitle}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{ui.pickText}</p>
                <p className="mt-5 text-xs font-medium text-ink-500">{ui.pickLang}</p>
                <div className="mt-2 grid gap-2">
                  {LANGS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => void start(l.code)}
                      className="flex items-center gap-3 rounded-xl border border-ink-200 px-4 py-3 text-left text-sm font-medium text-ink-900 transition-colors hover:border-[#1b6145] hover:bg-brand-50"
                    >
                      <span className="h-6 w-6 overflow-hidden rounded-full ring-1 ring-ink-200">{FLAGS[l.code]}</span> {l.label}
                      <Play className="ml-auto h-4 w-4 text-[#1b6145]" />
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => patch({ phase: 'idle' })} className="mt-4 w-full rounded-lg py-2 text-sm text-ink-500 hover:bg-ink-100">
                  {ui.cancel}
                </button>
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold text-ink-900">{state.phase === 'done' ? ui.endTitle : ui.errorTitle}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{state.phase === 'done' ? ui.endText : ui.errorText}</p>
                <div className="mt-6 grid gap-2">
                  <button type="button" onClick={() => void start(state.lang)} className="btn-primary w-full justify-center">
                    {ui.again}
                  </button>
                  {state.phase === 'done' && (
                    <button type="button" onClick={() => patch({ phase: 'idle' })} className="btn-secondary w-full justify-center">
                      {ui.explore}
                    </button>
                  )}
                  <button type="button" onClick={exit} className="w-full rounded-lg py-2 text-sm text-ink-500 hover:bg-ink-100">
                    {ui.exit}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </DemoContext.Provider>
  )
}

/** Botão "Ver demonstração" — só aparece quando a API está em modo demonstração (staging). Abre sozinho com `?demo`. */
export function DemoLauncher({ className, label }: { className?: string; label: string }) {
  const { open } = useDemo()
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    let alive = true
    api<{ enabled: boolean }>('/demo/status')
      .then((r) => {
        if (!alive) return
        setEnabled(r.enabled)
        if (r.enabled && new URLSearchParams(window.location.search).has('demo')) open()
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [open])
  if (!enabled) return null
  return (
    <button type="button" onClick={open} className={className}>
      <Play className="h-3.5 w-3.5 fill-current" /> {label}
    </button>
  )
}
