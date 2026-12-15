<template>
  <BaseModal v-model="showAddDialog" :title="editingEvent ? '编辑任务' : '创建任务'" size="lg">
    <form @submit.prevent="saveEvent" class="event-form">
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="form-group">
        <label class="form-label font-data" for="event-title">任务标题 *</label>
        <input
          id="event-title"
          v-model="eventForm.title"
          type="text"
          required
          class="form-input"
        />
      </div>

      <div class="form-group">
        <label class="form-label font-data" for="event-description">任务描述</label>
        <textarea
          id="event-description"
          v-model="eventForm.description"
          rows="3"
          class="form-input"
        ></textarea>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label font-data" for="event-startTime">开始时间 *</label>
          <input
            id="event-startTime"
            v-model="eventForm.startTime"
            type="datetime-local"
            required
            class="form-input"
          />
        </div>
        <div class="form-group">
          <label class="form-label font-data" for="event-endTime">结束时间</label>
          <input
            id="event-endTime"
            v-model="eventForm.endTime"
            type="datetime-local"
            class="form-input"
          />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label font-data" for="event-location">任务地点</label>
        <input id="event-location" v-model="eventForm.location" type="text" class="form-input" />
      </div>

      <div class="form-actions">
        <TechButton type="button" variant="outline" @click="showAddDialog = false">
          取消
        </TechButton>
        <TechButton type="submit" variant="primary">
          {{ editingEvent ? '更新' : '创建' }}
        </TechButton>
      </div>
    </form>
  </BaseModal>
</template>

<script setup>
import TechButton from '@/components/ui/TechButton.vue'
import BaseModal from '@/components/common/BaseModal.vue'
defineProps(['editingEvent', 'error', 'saveEvent'])
const showAddDialog = defineModel('showAddDialog')
const eventForm = defineModel('eventForm')
</script>

<style scoped>
.event-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-label {
  font-size: 0.7rem;
  color: var(--color-text-dim);
  letter-spacing: 0.1em;
}

.form-input {
  padding: 0.625rem 1rem;
  background: rgba(17, 24, 39, 0.5);
  border: 1px solid var(--color-border-subtle);
  border-radius: 2px;
  color: var(--color-text-heading);
  font-size: 0.9rem;
  transition: all 0.3s ease;
}

.form-input:focus {
  outline: none;
  border-color: var(--color-accent);
  box-shadow:
    0 0 0 2px rgba(124, 58, 237, 0.2),
    0 0 20px rgba(124, 58, 237, 0.08);
}

textarea.form-input {
  resize: vertical;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--color-border-subtle);
}

@media (max-width: 700px) {
  .form-row {
    grid-template-columns: minmax(0, 1fr);
  }
  .form-actions {
    flex-wrap: wrap;
  }
  .form-input {
    width: 100%;
    min-width: 0;
    font-size: 1rem;
  }
}
</style>
