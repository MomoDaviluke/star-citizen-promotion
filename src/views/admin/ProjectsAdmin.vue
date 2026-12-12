<!--
  @file 项目管理页面
  @description 管理活动项目的CRUD操作
  @module views/admin/ProjectsAdmin
-->

<template>
  <div class="projects-admin">
    <ManagedListNotice :error="listError" :loading="loading" @retry="reload()">
      这里更新项目接口与后台统计。首页和活动项目页展示独立精选内容，AI 查询的活动安排来自日历。
    </ManagedListNotice>
    <div class="toolbar">
      <div class="filter-group">
        <select v-model="statusFilter" class="filter-select" aria-label="项目状态">
          <option value="">全部状态</option>
          <option v-for="(label, value) in PROJECT_STATUS_MAP" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
      <button class="btn btn-primary" :disabled="loading || !!listError" @click="openCreateModal">创建项目</button>
    </div>

    <div class="table-container">
      <table class="data-table">
        <thead>
          <tr>
            <th>项目名称</th>
            <th>描述</th>
            <th>状态</th>
            <th>进度</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="project in filteredProjects" :key="project.id">
            <td data-label="项目名称" class="project-name">{{ project.name }}</td>
            <td data-label="描述" class="project-desc">{{ truncate(project.description, 50) }}</td>
            <td data-label="状态">
              <span class="status-badge" :class="`status-${project.status}`">
                {{ PROJECT_STATUS_MAP[project.status] || project.status }}
              </span>
            </td>
            <td data-label="进度">
              <div class="progress-meter">
                <div class="progress-bar">
                  <div class="progress-fill" :style="{ width: `${project.progress || 0}%` }"></div>
                </div>
                <span class="progress-text">{{ project.progress || 0 }}%</span>
              </div>
            </td>
            <td data-label="操作">
              <div class="action-buttons">
                <button class="btn btn-sm" @click="editProject(project)">编辑</button>
                <button class="btn btn-sm btn-danger" @click="deleteProject(project.id)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div v-if="!loading && !listError && filteredProjects.length === 0" class="empty-state">
        暂无项目数据
      </div>
    </div>

    <div v-if="editingProject" class="modal-overlay" @click.self="closeEdit">
      <div
        class="modal-content"
        v-dialog-focus
        role="dialog" aria-modal="true"
        @keydown.esc.stop="closeEdit"
        aria-labelledby="projects-dialog-title"
      >
        <div class="modal-header">
          <h3 id="projects-dialog-title">{{ modalMode === 'edit' ? '编辑项目' : '创建项目' }}</h3>
          <button class="modal-close" type="button" aria-label="关闭弹窗" @click="closeEdit">&times;</button>
        </div>
        <form @submit.prevent="saveEdit" class="edit-form">
          <div class="form-group">
            <label class="form-label" for="projects-name">项目名称</label>
            <input id="projects-name" v-model="editForm.name" type="text" class="form-input" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="projects-period">周期</label>
            <input id="projects-period" v-model="editForm.period" type="text" class="form-input" />
          </div>
          <div class="form-group">
            <label class="form-label" for="projects-description">描述</label>
            <textarea id="projects-description" v-model="editForm.description" class="form-input form-textarea" rows="3"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="projects-status">状态</label>
            <select id="projects-status" v-model="editForm.status" class="form-input">
              <option v-for="(label, value) in PROJECT_STATUS_MAP" :key="value" :value="value">{{ label }}</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="projects-progress">进度 (%)</label>
            <input id="projects-progress" v-model.number="editForm.progress" type="number" min="0" max="100" class="form-input" />
          </div>
          <p v-if="formError" role="alert">{{ formError }}</p>
          <div class="modal-actions">
            <button type="button" class="btn" @click="closeEdit">取消</button>
            <button type="submit" class="btn btn-primary" :disabled="isSaving">
              {{ isSaving ? '保存中...' : '保存' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { vDialogFocus } from './dialogFocus'
import { createLogger } from '../../utils/logger.js'
const logger = createLogger('ProjectsAdmin')

import { ref, computed } from 'vue'
import { useManagedList } from '@/composables/useManagedList'
import ManagedListNotice from '@/components/admin/ManagedListNotice.vue'
import { dataService } from '@/services'
import { PROJECT_STATUS_MAP } from '@/utils/labelMaps'

const { items: projects, loading, listError, reload } = useManagedList(dataService.getProjects)
const statusFilter = ref('')
const editingProject = ref(null)
const modalMode = ref('create')
const editForm = ref({ name: '', period: '', description: '', status: 'active', progress: 0 })
const isSaving = ref(false)
const formError = ref('')

const filteredProjects = computed(() => {
  if (!statusFilter.value) return projects.value
  return projects.value.filter(p => p.status === statusFilter.value)
})

function openCreateModal() {
  modalMode.value = 'create'
  editingProject.value = {}
  editForm.value = { name: '', period: '', description: '', status: 'active', progress: 0 }
}

function editProject(project) {
  modalMode.value = 'edit'
  editingProject.value = project
  editForm.value = {
    name: project.name || '',
    period: project.period || '',
    description: project.description || '',
    status: project.status || 'active',
    progress: project.progress || 0
  }
}

function closeEdit() {
  formError.value = ''
  editingProject.value = null
}

async function saveEdit() {
  formError.value = ''
  isSaving.value = true
  try {
    const response =
      modalMode.value === 'edit'
        ? await dataService.updateProject(editingProject.value.id, editForm.value)
        : await dataService.createProject(editForm.value)
    if (!response?.success) throw new Error(response?.error || '保存失败')
    if (statusFilter.value !== editForm.value.status) statusFilter.value = ''
    closeEdit()
    await reload(true)
  } catch (error) {
    formError.value = error.message || '保存失败，请稍后重试'
    logger.error('保存项目失败:', error)
  } finally {
    isSaving.value = false
  }
}

async function deleteProject(id) {
  if (confirm('确定要删除该项目吗？')) {
    try {
      await dataService.deleteProject(id)
      projects.value = projects.value.filter(p => p.id !== id)
    } catch (error) {
      logger.error('删除项目失败:', error)
    }
  }
}

function truncate(text, length) {
  if (!text) return ''
  return text.length > length ? text.slice(0, length) + '...' : text
}

</script>

<style scoped>
.projects-admin {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

[role="alert"] {
  color: var(--color-status-danger);
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.filter-select {
  padding: 0.5rem 0.75rem;
  background: var(--exp-paper);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-body);
  font-size: 0.85rem;
}

.table-container {
  background: var(--exp-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
}

.data-table th,
.data-table td {
  padding: 0.75rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--color-border);
}

.data-table th {
  background: rgba(95, 169, 255, 0.08);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--color-text-dim);
}

.project-name {
  font-weight: 500;
}

.project-desc {
  font-size: 0.85rem;
  color: var(--color-text-dim);
}

.status-badge {
  display: inline-block;
  padding: 0.25rem 0.5rem;
  border-radius: 3px;
  font-size: 0.7rem;
  font-weight: 600;
}

.status-active {
  background: rgba(78, 205, 196, 0.15);
  color: var(--color-status-online);
}

.status-completed {
  background: rgba(95, 169, 255, 0.15);
  color: var(--color-highlight);
}

.status-planning,
.status-cancelled {
  background: rgba(255, 159, 67, 0.15);
  color: var(--color-status-warning);
}

.progress-meter {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  width: 140px;
}

.progress-bar {
  flex: 1;
  height: 8px;
  overflow: hidden;
  background: rgba(95, 169, 255, 0.15);
  border-radius: 4px;
}

.progress-fill {
  height: 100%;
  background: var(--color-accent);
  border-radius: 4px;
  transition: width 0.3s ease;
}

.progress-text {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-size: 0.75rem;
  color: var(--color-text-dim);
}

.action-buttons {
  display: flex;
  gap: 0.5rem;
}

.btn-sm {
  padding: 0.35rem 0.6rem;
  font-size: 0.7rem;
}

.btn-danger {
  background: rgba(255, 107, 107, 0.2);
  border-color: var(--color-status-danger);
  color: var(--color-status-danger);
}

.empty-state {
  text-align: center;
  padding: 3rem;
  color: var(--color-text-dim);
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  background: var(--exp-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  padding: 1.5rem;
  width: 90%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1.25rem;
}

.modal-header h3 {
  margin: 0;
  font-size: 1.1rem;
}

.modal-close {
  background: none;
  border: none;
  color: var(--color-text-dim);
  font-size: 1.25rem;
  cursor: pointer;
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.edit-form .form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.edit-form .form-label {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--color-text-dim);
}

.edit-form .form-input {
  padding: 0.6rem 0.75rem;
  background: var(--exp-paper);
  border: 1px solid var(--color-border);
  border-radius: 4px;
  color: var(--color-text-body);
  font-size: 0.9rem;
}

.edit-form .form-input:focus {
  outline: none;
  border-color: var(--color-accent);
}

.edit-form .form-textarea {
  resize: vertical;
  min-height: 60px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

/*
 * 窄屏和带侧栏的小桌面切换为卡片
 * 将 5 列表格转为卡片，避免 375px 屏横向溢出
 */
@media (max-width: 768px), (min-width: 861px) and (max-width: 1000px) {
  .toolbar {
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
  }

  .filter-select {
    width: 100%;
  }

  .btn-primary,
  .btn {
    width: 100%;
    text-align: center;
  }

  .table-container {
    border: 0;
    background: transparent;
  }

  .data-table tr:last-child {
    margin-bottom: 0;
  }

  .data-table thead {
    display: none;
  }

  .data-table,
  .data-table tbody,
  .data-table tr,
  .data-table td {
    display: block;
    width: 100%;
  }

  .data-table tr {
    margin-bottom: 0.75rem;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: var(--exp-surface);
  }

  .data-table td {
    padding: 0.625rem 0.875rem;
    border-bottom: 1px solid var(--color-border);
    text-align: right;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 1rem;
  }

  .data-table td::before {
    content: attr(data-label);
    margin-right: auto;
    font-weight: 600;
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--color-text-dim);
  }

  .data-table td:first-child {
    border-bottom: 1px solid var(--color-border);
    background: rgba(95, 169, 255, 0.05);
  }

  /* 进度条在卡片中扩展宽度 */
  .progress-meter {
    width: 100%;
    max-width: 180px;
  }

  .action-buttons {
    gap: 0.5rem;
  }

  .action-buttons .btn-sm {
    flex: 1;
    padding: 0.5rem 0.75rem;
    min-height: 44px;
    font-size: 0.8rem;
  }

  .modal-content {
    width: 95%;
  }

  .modal-actions {
    flex-direction: column-reverse;
    gap: 0.5rem;
  }

  .modal-actions .btn {
    width: 100%;
    min-height: 44px;
  }
}
</style>
