<template>
  <p class="content-scope"><slot /></p>
  <div v-if="error" role="alert">
    {{ error }}
    <button class="btn btn-sm" type="button" @click="$emit('retry')">重新加载</button>
  </div>
  <p v-else-if="loading" role="status">正在读取列表…</p>
</template>

<script setup>
defineProps({ error: String, loading: Boolean })
defineEmits(['retry'])
</script>

<style scoped>
.content-scope {
  margin: 0;
  font-size: .875rem;
  line-height: 1.6;
  color: var(--color-text-dim);
}

[role="alert"] {
  color: var(--color-status-danger);
}
</style>
