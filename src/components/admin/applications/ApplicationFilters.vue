<template>
  <div class="toolbar">
    <div class="filter-group">
      <select v-model="statusFilter" class="filter-select" aria-label="申请状态">
        <option value="">全部状态</option>
        <option value="pending">待审核</option>
        <option value="approved">已通过</option>
        <option value="rejected">已拒绝</option>
      </select>
    </div>
    <div class="search-group">
      <input
        v-model="searchQuery"
        maxlength="100"
        type="text"
        class="search-input"
        aria-label="搜索姓名或邮箱"
        placeholder="搜索姓名或邮箱..."
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Review } from '@/types/api'

const statusFilter = defineModel<'' | Review['status']>('statusFilter')
const searchQuery = defineModel<string>('searchQuery')
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.filter-group,
.search-group {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.filter-select,
.search-input {
  padding: 0.5rem 0.75rem;
  background: var(--exp-paper);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-body);
  font-size: 0.85rem;
}

.search-input {
  width: 250px;
}
@media (max-width: 1100px) {
  .toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
  }

  .filter-group,
  .search-group {
    width: 100%;
  }

  .filter-select,
  .search-input {
    width: 100%;
  }
}
</style>
