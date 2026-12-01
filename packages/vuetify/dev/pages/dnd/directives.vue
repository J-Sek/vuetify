<template>
  <Shell title="v-drag / v-drop">
    <template #intro>Free move (axis, bounds, grid, controlled position) and drag sources carrying <code>data</code> to <code>v-drop</code> zones. Sortable lists also drop onto <code>v-drop</code>.</template>

    <div class="d-flex flex-column ga-8">
      <section>
        <code>v-drag.viewport.handle</code> floating toolbar, position written back in <code>onEnd</code>
        <v-toolbar
          v-drag.viewport.handle="{ position: toolbar, onEnd: s => toolbar = { x: s.x, y: s.y } }"
          class="mt-2"
          density="compact"
          rounded="lg"
          style="width: 280px; z-index: 10"
          elevation="8"
        >
          <v-icon class="ms-3" data-drag-handle icon="mdi-drag" tabindex="0" />
          <v-btn icon="mdi-format-bold" />
          <v-btn icon="mdi-format-italic" />
          <v-btn icon="mdi-format-underline" />
        </v-toolbar>
        <pre class="text-caption mt-2">{{ toolbar }}</pre>
      </section>

      <section>
        page-builder canvas: <code>v-drag.parent</code> + <code>grid: 16</code>, drop palette chips into the canvas
        <div class="d-flex ga-4 mt-2">
          <div class="d-flex flex-column ga-2">
            <v-chip v-for="type in ['Heading', 'Text', 'Image']" :key="type" v-drag="{ data: type, group: 'blocks' }" :text="type" label />
          </div>
          <div
            v-drop="{ group: 'blocks', onDrop: addBlock }"
            class="canvas flex-1-1"
          >
            <v-sheet
              v-for="block in blocks"
              :key="block.id"
              v-drag.parent="{ position: block.at, grid: 16, onEnd: s => block.at = { x: s.x, y: s.y } }"
              class="block pa-2"
              color="surface-variant"
              rounded
            >{{ block.type }}</v-sheet>
          </div>
        </div>
      </section>

      <section>
        list rows to <code>v-drop</code> zones: assign to a person (keeps the item), trash (returns <code>true</code>, removes it)
        <div class="d-flex ga-4 mt-2">
          <v-list v-model:items="todo" class="flex-1-1" group="todo" item-title="title" item-value="id" border sortable />
          <div class="d-flex flex-column ga-2" style="width: 220px">
            <v-card v-for="person in people" :key="person.name" v-drop="{ group: 'todo', onDrop: p => assign(person, p) }" class="zone" :subtitle="person.tasks.join(', ') || 'no tasks'" :title="person.name" variant="tonal" />
            <v-card v-drop="{ group: 'todo', onDrop: () => true }" class="zone" prepend-icon="mdi-delete" title="Trash" variant="tonal" />
          </div>
        </div>
      </section>

      <section>
        <v-btn text="Open draggable dialog" @click="dialog = true" />
        <v-dialog v-model="dialog" max-width="360">
          <v-card v-drag.viewport.handle>
            <v-card-title class="d-flex align-center" data-drag-handle style="cursor: grab">Drag me by the title</v-card-title>
            <v-card-text>The dialog content moves with <code>v-drag.viewport.handle</code>; no VDialog prop needed.</v-card-text>
          </v-card>
        </v-dialog>
      </section>
    </div>
  </Shell>
</template>

<script setup>
  import { ref, shallowRef } from 'vue'
  import Shell from '../../dnd/Shell.vue'
  import { tasks } from '../../dnd/data'

  const toolbar = ref({ x: 0, y: 0 })
  const blocks = ref([{ id: 1, type: 'Heading', at: { x: 16, y: 16 } }])
  const todo = ref(tasks(6))
  const people = ref([{ name: 'Ada', tasks: [] }, { name: 'Linus', tasks: [] }])
  const dialog = shallowRef(false)

  function addBlock (payload, pointer) {
    const canvas = document.querySelector('.canvas').getBoundingClientRect()
    const snap = v => Math.max(0, Math.round(v / 16) * 16)
    blocks.value.push({ id: Date.now(), type: payload.data, at: { x: snap(pointer.x - canvas.left - 40), y: snap(pointer.y - canvas.top - 16) } })
  }

  function assign (person, payload) {
    person.tasks.push(...payload.items.map(item => item.title))
  }
</script>

<style>
  .canvas {
    position: relative;
    height: 280px;
    border: 1px dashed rgba(var(--v-border-color), .4);
    border-radius: 8px;
    background-image: radial-gradient(rgba(var(--v-theme-on-surface), .2) 1px, transparent 1px);
    background-size: 16px 16px;
  }
  .canvas .block {
    position: absolute;
    top: 0;
    left: 0;
    width: 160px;
    cursor: grab;
  }
  .v-drop--over {
    outline: 2px solid rgb(var(--v-theme-primary));
  }
</style>
