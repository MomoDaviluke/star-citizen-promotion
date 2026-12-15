<template>
  <div class="table-container" :aria-busy="loading">
    <table class="data-table">
      <thead>
        <tr>
          <th>申请人</th>
          <th>联系方式</th>
          <th>游戏经验</th>
          <th>提交时间</th>
          <th>状态</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="app in applications" :key="app.id">
          <td data-label="申请人">
            <div class="applicant-info">
              <span class="applicant-name">{{ app.name }}</span>
              <span class="applicant-discord" v-if="app.discord">
                Discord: {{ app.discord }}
              </span>
            </div>
          </td>
          <td data-label="联系方式">
            <a :href="`mailto:${app.email}`" class="email-link">
              {{ app.email }}
            </a>
          </td>
          <td data-label="游戏经验">
            <span class="experience-preview" :title="app.experience">
              {{ truncate(app.experience, 30) || '未填写' }}
            </span>
          </td>
          <td data-label="提交时间">{{ formatDate(app.created_at) }}</td>
          <td data-label="状态">
            <span class="status-badge" :class="`status-${app.status}`">
              {{ getApplicationStatusLabel(app.status) }}
            </span>
          </td>
          <td data-label="操作">
            <div class="action-buttons">
              <button
                class="btn btn-sm"
                @click="viewApplication(app)"
                title="查看详情"
              >
                查看
              </button>
              <button
                v-if="app.status === 'pending'"
                class="btn btn-sm btn-success"
                @click="updateStatus(app.id, 'approved')"
                title="通过申请"
              >
                通过
              </button>
              <button
                v-if="app.status === 'pending'"
                class="btn btn-sm btn-danger"
                @click="updateStatus(app.id, 'rejected')"
                title="拒绝申请"
              >
                拒绝
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="!loading && !loadError && applications.length === 0" class="empty-state">
      暂无申请记录
    </div>
  </div>

  <div class="pagination" v-if="pagination?.total > pagination?.limit">
    <button
      class="btn btn-sm"
      :disabled="loading || pagination.offset === 0"
      @click="loadPage(pagination.offset - pagination.limit)"
    >
      上一页
    </button>
    <span class="page-info">
      {{ pagination.offset + 1 }} - {{ Math.min(pagination.offset + pagination.limit, pagination.total) }} / {{ pagination.total }}
    </span>
    <button
      class="btn btn-sm"
      :disabled="loading || !pagination.hasMore"
      @click="loadPage(pagination.offset + pagination.limit)"
    >
      下一页
    </button>
  </div>
</template>

<script setup>
import { getApplicationStatusLabel } from '@/utils/labelMaps'
defineProps([
  'applications', 'pagination', 'loadError', 'loading', 'updateStatus', 'loadPage',
  'viewApplication', 'formatDate', 'truncate'
])
</script>

<style scoped src="./ApplicationTable.css"></style>
