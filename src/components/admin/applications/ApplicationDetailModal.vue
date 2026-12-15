<template>
  <Teleport to="body">
    <div v-if="selectedApplication" class="modal-overlay admin-surface" @click.self="closeModal">
      <div
        class="modal-content"
        v-dialog-focus
        role="dialog" aria-modal="true"
        @keydown.esc.stop="closeModal"
        aria-labelledby="applications-dialog-title"
      >
        <div class="modal-header">
          <h3 id="applications-dialog-title">申请详情</h3>
          <button class="modal-close" type="button" aria-label="关闭弹窗" @click="closeModal">×</button>
        </div>
        <div class="modal-body">
          <div class="detail-row">
            <span class="detail-label">姓名</span>
            <span class="detail-value">{{ selectedApplication.name }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-label">邮箱</span>
            <span class="detail-value">{{ selectedApplication.email }}</span>
          </div>
          <div class="detail-row" v-if="selectedApplication.discord">
            <span class="detail-label">Discord</span>
            <span class="detail-value">{{ selectedApplication.discord }}</span>
          </div>
          <div class="detail-row" v-if="selectedApplication.availability">
            <span class="detail-label">在线时间</span>
            <span class="detail-value">{{ getAvailabilityLabel(selectedApplication.availability) }}</span>
          </div>
          <div class="detail-row" v-if="selectedApplication.experience">
            <span class="detail-label">游戏经验</span>
            <p class="detail-text">{{ selectedApplication.experience }}</p>
          </div>
          <div class="detail-row" v-if="selectedApplication.reason">
            <span class="detail-label">加入原因</span>
            <p class="detail-text">{{ selectedApplication.reason }}</p>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" @click="closeModal">关闭</button>
          <template v-if="selectedApplication.status === 'pending'">
            <button
              class="btn btn-danger"
              @click="updateStatus(selectedApplication.id, 'rejected')"
            >
              拒绝
            </button>
            <button
              class="btn btn-primary"
              @click="updateStatus(selectedApplication.id, 'approved')"
            >
              通过
            </button>
          </template>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { vDialogFocus } from '@/views/admin/dialogFocus'
import { getAvailabilityLabel } from '@/utils/labelMaps'
defineProps(['selectedApplication', 'updateStatus', 'closeModal'])
</script>

<style scoped>
.btn-danger {
  background: rgba(255, 107, 107, 0.2);
  border-color: var(--color-status-danger);
  color: var(--color-status-danger);
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal-content {
  width: 90%;
  max-width: 500px;
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border);
  border-radius: 8px;
  overflow-y: auto;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1rem 1.25rem;
  border-bottom: 1px solid var(--color-border);
}

.modal-header h3 {
  margin: 0;
  font-size: 1.1rem;
}

.modal-close {
  background: transparent;
  border: none;
  color: var(--color-text-dim);
  font-size: 1.5rem;
  cursor: pointer;
}

.modal-body {
  padding: 1.25rem;
}

.detail-row {
  margin-bottom: 1rem;
}

.detail-label {
  display: block;
  font-size: 0.75rem;
  color: var(--color-text-dim);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: 0.25rem;
}

.detail-value {
  font-size: 0.95rem;
}

.detail-text {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--color-text-dim);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  border-top: 1px solid var(--color-border);
}

@media (max-width: 560px) {
  .modal-content {
    width: 95%;
  }

  .modal-footer {
    flex-direction: column-reverse;
    gap: 0.5rem;
  }

  .modal-footer .btn.btn-primary,
  .modal-footer .btn {
    width: 100%;
    min-height: 44px;
  }
}
</style>
