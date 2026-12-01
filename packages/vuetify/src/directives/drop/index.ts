// Composables
import { registerZone, session } from '@/composables/sortable/context'

// Utilities
import { effectScope, watch } from 'vue'
import { isFunction } from '@/util'

// Types
import type { DirectiveBinding } from 'vue'
import type { SortableDropPayload } from '@/composables/sortable/context'

export interface DropDirectiveOptions<T = unknown> {
  group?: string
  canDrop?: (payload: SortableDropPayload<T>) => boolean
  onDrop: (payload: SortableDropPayload<T>, pointer: { x: number, y: number }) => boolean | Promise<boolean> | void
}

export interface DropDirectiveBinding extends Omit<DirectiveBinding, 'value'> {
  value?: DropDirectiveOptions | DropDirectiveOptions['onDrop'] | null
}

const zones = new WeakMap<HTMLElement, { options: DropDirectiveOptions, destroy: () => void }>()
let uid = 0

function normalize (value: DropDirectiveBinding['value']): DropDirectiveOptions | null {
  if (!value) return null
  return isFunction(value) ? { onDrop: value } : value
}

function mounted (el: HTMLElement, binding: DropDirectiveBinding) {
  const options = normalize(binding.value)
  if (!options) return
  const id = `v-drop-${uid++}`
  const entry = { options, destroy: () => {} }
  const unregister = registerZone({
    id,
    el: () => el,
    group: () => entry.options.group,
    canDrop: payload => entry.options.canDrop?.(payload) !== false,
    drop: (payload, point) => entry.options.onDrop(payload, point),
  })
  const scope = effectScope(true)
  scope.run(() => {
    watch(() => session.value?.over === id && session.value.aim?.accepted, over => {
      el.classList.toggle('v-drop--over', !!over)
    })
  })
  entry.destroy = () => {
    unregister()
    scope.stop()
    el.classList.remove('v-drop--over')
  }
  zones.set(el, entry)
}

function updated (el: HTMLElement, binding: DropDirectiveBinding) {
  const options = normalize(binding.value)
  const entry = zones.get(el)
  if (!options) return unmounted(el)
  if (!entry) return mounted(el, binding)
  entry.options = options
}

function unmounted (el: HTMLElement) {
  zones.get(el)?.destroy()
  zones.delete(el)
}

export const Drop = {
  mounted,
  updated,
  unmounted,
}

export default Drop
