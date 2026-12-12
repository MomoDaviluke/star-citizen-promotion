<script setup>
import { computed } from 'vue'
import { siteConfig } from '@/config/site.config'

const props = defineProps({ url: { type: String, default: () => siteConfig.siteInfo.discord } })
const invite = computed(() => {
  try {
    const url = new URL(props.url)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    const short = url.hostname === 'discord.gg' && /^\/[\w-]+\/?$/.test(url.pathname)
    const long = url.hostname === 'discord.com' && /^\/invite\/[\w-]+\/?$/.test(url.pathname)
    return short || long ? url.origin + url.pathname : null
  } catch { return null }
})
</script>

<template>
  <a v-if="invite" :href="invite" rel="noreferrer">加入 Discord</a>
</template>
