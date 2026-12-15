<!--
  @file 申请管理页面
  @description 管理入队申请，支持审核、拒绝等操作
  @module views/admin/ApplicationsAdmin
-->

<template>
  <div class="applications-admin">
    <ApplicationFilters
      v-model:statusFilter="statusFilter"
      v-model:searchQuery="searchQuery"
    />

    <div v-if="loadError" role="alert">
      申请列表加载失败，已保留上次结果。
      <button class="btn btn-sm" @click="loadApplications(failedOffset)">重试</button>
    </div>
    <p v-if="reviewError" role="alert">审核失败，请刷新后重试。</p>
    <ApplicationTable
      :applications="applications"
      :pagination="pagination"
      :loadError="loadError"
      :loading="loading"
      :updateStatus="updateStatus"
      :loadPage="loadPage"
      :viewApplication="viewApplication"
      :formatDate="formatDate"
      :truncate="truncate"
    />
  </div>

  <ApplicationDetailModal
    :selectedApplication="selectedApplication"
    :updateStatus="updateStatus"
    :closeModal="closeModal"
  />
</template>

<script setup>
import ApplicationFilters from '@/components/admin/applications/ApplicationFilters.vue'
import ApplicationTable from '@/components/admin/applications/ApplicationTable.vue'
import ApplicationDetailModal from '@/components/admin/applications/ApplicationDetailModal.vue'
import { useApplicationsAdmin } from '@/composables/useApplicationsAdmin'

const {
  applications, statusFilter, searchQuery, selectedApplication, pagination, loadError, reviewError,
  failedOffset, loading, loadApplications, updateStatus, loadPage, viewApplication, closeModal,
  formatDate, truncate
} = useApplicationsAdmin()
</script>

<style scoped>
.applications-admin {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.btn-sm {
  padding: 0.35rem 0.6rem;
  font-size: 0.7rem;
}

.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
}
@media (max-width: 1100px) {

  .pagination {
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .pagination .btn-sm {
    min-height: 44px;
    padding: 0.5rem 1rem;
  }
}
</style>
