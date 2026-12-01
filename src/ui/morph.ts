/**
 * Continuity between places: the thing you clicked grows into the page it
 * opens (a dock tab, a World row, a board encounter), and a resolved encounter
 * shrinks back into its card on the board. Built on the View Transitions API;
 * where it is missing, or motion is reduced, the navigation just happens.
 *
 * Only the morphing element and the page area move. The rail, table bar and
 * tray carry their own transition names in base.css and hold still.
 */
import { nextTick, ref } from 'vue'

const NAME = 'morph'
/** The page area every place renders into (App.vue). */
export const PAGE_TARGET = '.page-content'

type ViewTransitionDoc = Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> } }

function reduced(): boolean {
  const motion = document.documentElement.dataset.motion
  return motion === 'reduced' || (motion !== 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}

/** A short wait. Not requestAnimationFrame: the browser pauses frames while a view transition's update runs. */
const frame = () => new Promise<void>(r => setTimeout(r, 16))

/** Waits (briefly) for the element the new state should morph into. */
async function waitFor(selector: string, ms = 400): Promise<HTMLElement | null> {
  const until = performance.now() + ms
  for (;;) {
    const el = document.querySelector<HTMLElement>(selector)
    if (el && el.childElementCount && el.getBoundingClientRect().width) return el
    if (performance.now() > until) return el
    await frame()
  }
}

/**
 * Runs `go` (usually a router push) as a morph from `from` into the element
 * `into` names once the new state is on screen.
 */
export async function morph(from: Element | null | undefined, go: () => unknown, into: string = PAGE_TARGET): Promise<void> {
  const doc = document as ViewTransitionDoc
  if (!doc.startViewTransition || !(from instanceof HTMLElement) || !from.isConnected || reduced()) { await go(); return }
  const root = document.documentElement
  from.style.setProperty('view-transition-name', NAME)
  root.dataset.morphing = 'true'
  let target: HTMLElement | null = null
  try {
    const t = doc.startViewTransition(async () => {
      from.style.removeProperty('view-transition-name')
      await go()
      await nextTick()
      await frame()
      target = await waitFor(into)
      target?.style.setProperty('view-transition-name', NAME)
    })
    await t.finished
  } catch {
    // A transition that could not run still navigated; nothing to undo
  } finally {
    from.style.removeProperty('view-transition-name')
    ;(target as HTMLElement | null)?.style.removeProperty('view-transition-name')
    delete root.dataset.morphing
  }
}

/** Where a board's encounter came from, so resolving it can go back to that card. */
export const encounterReturn = { encounterId: null as string | null, campaignId: '', sessionId: '', panelId: '' }

/** A board panel that should light up once it is back on screen (a resolved encounter's card). */
export const glowPanel = ref<string | null>(null)
export function flashPanel(id: string, ms = 1600): void {
  glowPanel.value = id
  setTimeout(() => { if (glowPanel.value === id) glowPanel.value = null }, ms)
}
