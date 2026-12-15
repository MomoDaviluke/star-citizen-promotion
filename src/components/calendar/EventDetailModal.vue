<template>
  <BaseModal v-model="showDetailDialog" :title="selectedEvent?.title || '任务详情'" size="lg">
    <div v-if="selectedEvent" class="event-detail">
      <div class="detail-header">
        <StatusIndicator
          :type="getStatusType(selectedEvent.status)"
          :label="getStatusText(selectedEvent.status).toUpperCase()"
          size="small"
        />
        <span class="detail-time font-data">{{ formatDateTime(selectedEvent.startTime) }}</span>
      </div>

      <div class="detail-body">
        <p class="detail-description">{{ selectedEvent.description }}</p>

        <div class="detail-info">
          <div class="info-item">
            <span class="info-label font-data">LOCATION</span>
            <span class="info-value">{{ selectedEvent.location || '未指定' }}</span>
          </div>
          <div class="info-item">
            <span class="info-label font-data">PARTICIPANTS</span>
            <span class="info-value font-data">
              {{ selectedEvent.participantCount ?? selectedEvent.participants?.length ?? 0 }}
            </span>
          </div>
        </div>
      </div>

      <div class="detail-actions">
        <span v-if="signupClosed(selectedEvent)" class="signup-closed" role="status">报名已截止</span>
        <TechButton
          v-else-if="!isParticipating(selectedEvent)"
          variant="primary"
          @click="joinEvent(selectedEvent.id)"
        >
          报名参加
        </TechButton>
        <TechButton v-else variant="outline" @click="leaveEvent(selectedEvent.id)">
          取消报名
        </TechButton>
        <TechButton v-if="isAdmin" variant="outline" @click="editEvent(selectedEvent)">
          编辑
        </TechButton>
        <TechButton
          v-if="isAdmin"
          variant="outline"
          class="danger"
          @click="deleteEvent(selectedEvent.id)"
        >
          删除
        </TechButton>
      </div>
    </div>
  </BaseModal>
</template>

<script setup>
import StatusIndicator from '@/components/ui/StatusIndicator.vue'
import TechButton from '@/components/ui/TechButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
defineProps([
  'signupClosed', 'selectedEvent', 'isAdmin', 'editEvent', 'joinEvent', 'leaveEvent', 'deleteEvent',
  'isParticipating', 'getStatusText', 'getStatusType', 'formatDateTime'
])
const showDetailDialog = defineModel('showDetailDialog')
</script>

<style scoped>
.event-detail {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--color-border-subtle);
}

.detail-time {
  font-size: 0.85rem;
  color: var(--color-text-dim);
  letter-spacing: 0.05em;
}

.detail-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.detail-description {
  margin: 0;
  color: var(--color-text-label);
  line-height: 1.6;
}

.detail-info {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  padding: 1rem;
  background: var(--color-bg-deep);
  border: 1px solid var(--color-border-subtle);
}

.info-item {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.info-label {
  font-size: 0.65rem;
  color: var(--color-text-dim);
  letter-spacing: 0.1em;
}

.info-value {
  font-size: 0.9rem;
  color: var(--color-text-heading);
  font-weight: 500;
}

.detail-actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border-subtle);
}

@media (max-width: 700px) {
  .detail-info {
    grid-template-columns: minmax(0, 1fr);
  }
  .detail-header,
  .detail-actions {
    flex-wrap: wrap;
  }
}
</style>
