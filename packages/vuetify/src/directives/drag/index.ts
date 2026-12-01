// Composables
import { registerContainer } from '@/composables/sortable/context'

// Utilities
import { nextTick } from 'vue'
import { isFunction, isString } from '@/util'

// Types
import type { DirectiveBinding } from 'vue'
import type { SortableContainer } from '@/composables/sortable/context'

export interface DragState<T = unknown> {
  el: HTMLElement
  data: T | undefined
  x: number
  y: number
  pointer: { x: number, y: number }
  via: 'pointer' | 'keyboard'
}

export interface DragDirectiveOptions<T = unknown> {
  disabled?: boolean
  handle?: string
  cancel?: string
  threshold?: number
  position?: { x: number, y: number }
  axis?: 'x' | 'y'
  bounds?: 'parent' | 'viewport' | string | Element
  grid?: number | [number, number]
  data?: T
  group?: string
  onStart?: (state: DragState<T>) => boolean | void
  onMove?: (state: DragState<T>) => void
  onEnd?: (state: DragState<T>) => void
}

export interface DragDirectiveBinding extends Omit<DirectiveBinding, 'modifiers' | 'value'> {
  value?: DragDirectiveOptions | DragDirectiveOptions['onEnd'] | false | null
  modifiers: {
    x?: boolean
    y?: boolean
    parent?: boolean
    viewport?: boolean
    handle?: boolean
  }
}

const THRESHOLD = 3
const KEY_STEP = 8
const CANCEL = 'input, textarea, select, [contenteditable="true"]'

interface DragInstance {
  options: DragDirectiveOptions
  offset: { x: number, y: number }
  destroy: () => void
}

const instances = new WeakMap<HTMLElement, DragInstance>()
let uid = 0

function normalize (binding: DragDirectiveBinding): DragDirectiveOptions | null {
  const value = binding.value
  if (value === false) return null
  const options: DragDirectiveOptions = isFunction(value) ? { onEnd: value } : { ...value }
  const { modifiers } = binding
  if (modifiers.x) options.axis ??= 'x'
  if (modifiers.y) options.axis ??= 'y'
  if (modifiers.parent) options.bounds ??= 'parent'
  if (modifiers.viewport) options.bounds ??= 'viewport'
  if (modifiers.handle) options.handle ??= '[data-drag-handle]'
  return options
}

function apply (el: HTMLElement, offset: { x: number, y: number }) {
  el.style.translate = offset.x || offset.y ? `${offset.x}px ${offset.y}px` : ''
}

function boundsRect (el: HTMLElement, bounds: DragDirectiveOptions['bounds']) {
  if (!bounds) return null
  if (bounds === 'viewport') return { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight }
  const target = bounds === 'parent' ? el.parentElement : isString(bounds) ? el.closest(bounds) : bounds
  return target?.getBoundingClientRect() ?? null
}

function snap (value: number, step: number | undefined) {
  return step ? Math.round(value / step) * step : value
}

function createFreeMove (el: HTMLElement, instance: DragInstance) {
  let press: {
    id: number
    x: number
    y: number
    started: boolean
    base: { x: number, y: number }
    limit: ReturnType<typeof limits>
  } | null = null

  function handleEl () {
    const { handle } = instance.options
    return handle ? el.querySelector<HTMLElement>(handle) : el
  }

  function state (via: DragState['via'], pointer: { x: number, y: number }): DragState {
    return { el, data: undefined, x: instance.offset.x, y: instance.offset.y, pointer, via }
  }

  function limits () {
    const rect = el.getBoundingClientRect()
    const area = boundsRect(el, instance.options.bounds)
    if (!area) return { minX: -Infinity, maxX: Infinity, minY: -Infinity, maxY: Infinity }
    const { x, y } = instance.offset
    return {
      minX: x + area.left - rect.left,
      maxX: x + area.right - rect.right,
      minY: y + area.top - rect.top,
      maxY: y + area.bottom - rect.bottom,
    }
  }

  function place (dx: number, dy: number, base: { x: number, y: number }, limit: ReturnType<typeof limits>) {
    const { axis, grid } = instance.options
    const [gx, gy] = Array.isArray(grid) ? grid : [grid, grid]
    const x = axis === 'y' ? base.x : snap(base.x + dx, gx)
    const y = axis === 'x' ? base.y : snap(base.y + dy, gy)
    instance.offset = {
      x: Math.min(Math.max(x, limit.minX), limit.maxX),
      y: Math.min(Math.max(y, limit.minY), limit.maxY),
    }
    apply(el, instance.offset)
  }

  function finish (pointer: { x: number, y: number }, via: DragState['via']) {
    instance.options.onEnd?.(state(via, pointer))
    const position = instance.options.position
    if (position) {
      nextTick(() => {
        instance.offset = { ...instance.options.position! }
        apply(el, instance.offset)
      })
    }
  }

  function onPointerdown (e: PointerEvent) {
    const target = e.target as Element
    const handle = handleEl()
    if (instance.options.disabled || !e.isPrimary || e.button !== 0 || !handle?.contains(target)) return
    if (target.closest(instance.options.cancel ?? CANCEL)) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, started: false, base: { ...instance.offset }, limit: limits() }
    document.addEventListener('pointermove', onPointermove)
    document.addEventListener('pointerup', onPointerup)
    document.addEventListener('pointercancel', onPointerup)
  }

  function onPointermove (e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    const dx = e.clientX - press.x
    const dy = e.clientY - press.y
    const pointer = { x: e.clientX, y: e.clientY }
    if (!press.started) {
      if (Math.hypot(dx, dy) < (instance.options.threshold ?? THRESHOLD)) return
      if (instance.options.onStart?.(state('pointer', pointer)) === false) return stop()
      press.started = true
      getSelection()?.removeAllRanges()
      document.documentElement.style.setProperty('user-select', 'none')
      el.classList.add('v-drag--dragging')
    }
    place(dx, dy, press.base, press.limit)
    instance.options.onMove?.(state('pointer', pointer))
  }

  function onPointerup (e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    const started = press.started
    stop()
    if (started) finish({ x: e.clientX, y: e.clientY }, 'pointer')
  }

  function stop () {
    press = null
    el.classList.remove('v-drag--dragging')
    document.removeEventListener('pointermove', onPointermove)
    document.removeEventListener('pointerup', onPointerup)
    document.removeEventListener('pointercancel', onPointerup)
    document.documentElement.style.removeProperty('user-select')
  }

  function onKeydown (e: KeyboardEvent) {
    if (instance.options.disabled || e.target !== handleEl()) return
    const [gx, gy] = Array.isArray(instance.options.grid) ? instance.options.grid : [instance.options.grid, instance.options.grid]
    const scale = e.shiftKey ? 4 : 1
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-(gx ?? KEY_STEP), 0],
      ArrowRight: [gx ?? KEY_STEP, 0],
      ArrowUp: [0, -(gy ?? KEY_STEP)],
      ArrowDown: [0, gy ?? KEY_STEP],
    }
    const step = steps[e.key]
    if (!step) return
    e.preventDefault()
    const rect = el.getBoundingClientRect()
    const pointer = { x: rect.left, y: rect.top }
    if (instance.options.onStart?.(state('keyboard', pointer)) === false) return
    place(step[0] * scale, step[1] * scale, { ...instance.offset }, limits())
    finish(pointer, 'keyboard')
  }

  el.addEventListener('pointerdown', onPointerdown)
  el.addEventListener('keydown', onKeydown)
  return () => {
    stop()
    el.removeEventListener('pointerdown', onPointerdown)
    el.removeEventListener('keydown', onKeydown)
  }
}

function createSource (el: HTMLElement, instance: DragInstance) {
  el.dataset.sortableIndex = '0'
  const container: SortableContainer = {
    id: `v-drag-${uid++}`,
    kind: 'drag',
    el: () => el,
    group: () => instance.options.group,
    canStart (row, target) {
      if (instance.options.disabled || row !== el) return false
      if (target.closest(instance.options.cancel ?? CANCEL)) return false
      const { handle } = instance.options
      return !handle || !!target.closest(handle)
    },
    grab: () => ({ keys: new Set([instance.options.data]), items: [instance.options.data] }),
    aim: () => null,
    commit: () => {},
    remove: () => {},
  }
  const unregister = registerContainer(container)
  return () => {
    unregister()
    delete el.dataset.sortableIndex
  }
}

function setup (el: HTMLElement, options: DragDirectiveOptions) {
  const instance: DragInstance = { options, offset: { ...options.position ?? { x: 0, y: 0 } }, destroy: () => {} }
  const touchTarget = options.handle ? el.querySelector<HTMLElement>(options.handle) : el
  touchTarget?.style.setProperty('touch-action', 'none')
  if (options.data !== undefined) instance.destroy = createSource(el, instance)
  else {
    apply(el, instance.offset)
    instance.destroy = createFreeMove(el, instance)
  }
  instances.set(el, instance)
}

function mounted (el: HTMLElement, binding: DragDirectiveBinding) {
  const options = normalize(binding)
  if (options) setup(el, options)
}

function updated (el: HTMLElement, binding: DragDirectiveBinding) {
  const options = normalize(binding)
  const instance = instances.get(el)
  if (!options) return unmounted(el)
  if (!instance || (options.data === undefined) !== (instance.options.data === undefined)) {
    unmounted(el)
    return setup(el, options)
  }
  const moved = options.position && (options.position.x !== instance.offset.x || options.position.y !== instance.offset.y)
  instance.options = options
  if (moved && !el.classList.contains('v-drag--dragging')) {
    instance.offset = { ...options.position! }
    apply(el, instance.offset)
  }
}

function unmounted (el: HTMLElement) {
  instances.get(el)?.destroy()
  instances.delete(el)
}

function getSSRProps (binding: DragDirectiveBinding) {
  const position = normalize(binding)?.position
  return position ? { style: { translate: `${position.x}px ${position.y}px` } } : {}
}

export const Drag = {
  mounted,
  updated,
  unmounted,
  getSSRProps,
}

export default Drag
