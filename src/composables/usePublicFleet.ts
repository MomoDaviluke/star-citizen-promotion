import type * as Api from '@/types/api'
import { computed, onMounted } from 'vue'
import { useFleetStore } from '@/stores/fleet'
import catalogue, { fleetCategory } from '@/data/shipDatabase'

const offline = Object.entries(catalogue).map(([slug, ship]) => ({ ...ship, slug }))
const categories = { combat: '战斗', transport: '运输', explore: '探索', support: '支援' }

// Only API rows determine membership. The catalogue supplies V6 presentation fields.
function present(row: Api.Ship['data']) {
  const model = offline.find(item => item.slug === row.id || item.name === row.ship || item.slug === row.ship)
  const originalCategory = model && fleetCategory(model) === row.category
  const category = (row.category && categories[row.category]) ?? row.category ?? '其他'
  return {
    specs: [], details: [], systemStatus: [], manufacturer: '未提供制造商',
    ...model,
    slug: row.id,
    name: row.name,
    category: originalCategory ? model.category : category,
    categoryEn: originalCategory ? model.categoryEn : row.category?.toUpperCase() ?? '',
    role: row.ship === model?.name ? model.role : row.ship,
    description: row.description ? [row.description] : model?.description ?? [],
    image: /^(?:\/(?!\/)|https?:\/\/)/i.test(row.image ?? '') ? row.image : model?.image
  }
}

export function usePublicFleet() {
  if (import.meta.env.VITE_USE_API === 'false' ||
      (!import.meta.env.PROD && import.meta.env.VITE_USE_API !== 'true')) return computed(() => offline)
  const store = useFleetStore()
  onMounted(() => store.loadPublicFleet())
  return computed(() => store.publicShips?.map(present) ?? offline)
}
