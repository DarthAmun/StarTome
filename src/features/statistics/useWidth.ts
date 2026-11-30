import { onMounted, onUnmounted, ref, type Ref } from 'vue'

/** The width of an element, kept current as the page resizes. */
export function useWidth(el: Ref<HTMLElement | null>): Ref<number> {
  const width = ref(0)
  let ro: ResizeObserver | null = null
  onMounted(() => {
    if (!el.value) return
    width.value = el.value.clientWidth
    ro = new ResizeObserver(([e]) => { if (e) width.value = Math.floor(e.contentRect.width) })
    ro.observe(el.value)
  })
  onUnmounted(() => ro?.disconnect())
  return width
}
