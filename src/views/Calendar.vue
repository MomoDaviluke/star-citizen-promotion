<template>
  <div class="calendar-page">
    <RouteScene
      heading-id="calendar-title"
      title="活动日历"
      eyebrow="飞行计划"
      code="FLIGHT SCHEDULE"
      tone="steel"
      summary="按月查看舰队日程，打开活动详情了解集合时间、地点和报名情况。"
      image="/images/voyage/port-wide.webp"
      mobile-image="/images/voyage/port-mobile.webp"
    />
    <section class="explore-sheet" aria-labelledby="month-title">
      <div class="sheet-wrap">
        <CalendarHeader
          :viewMode="viewMode"
          :viewModes="viewModes"
          :isAdmin="isAdmin"
          :formattedDate="formattedDate"
          :setViewMode="setViewMode"
          :goToday="goToday"
          :goNext="goNext"
          :goPrev="goPrev"
          :openCreateDialog="openCreateDialog"
        />
        <CalendarGrid
          :signupClosed="signupClosed"
          :viewMode="viewMode"
          :weekDays="weekDays"
          :loading="loading"
          :error="error"
          :filteredEvents="filteredEvents"
          :calendarDays="calendarDays"
          :loadData="loadData"
          :selectEvent="selectEvent"
          :joinEvent="joinEvent"
          :leaveEvent="leaveEvent"
          :isParticipating="isParticipating"
          :getStatusVariant="getStatusVariant"
          :getStatusText="getStatusText"
          :formatTime="formatTime"
        />
      </div>
    </section>
    <!-- 添加/编辑弹窗 -->
    <EventFormModal
      :editingEvent="editingEvent"
      :error="error"
      :saveEvent="saveEvent"
      v-model:showAddDialog="showAddDialog"
      v-model:eventForm="eventForm"
    />

    <!-- 详情弹窗 -->
    <EventDetailModal
      :signupClosed="signupClosed"
      :selectedEvent="selectedEvent"
      :isAdmin="isAdmin"
      :editEvent="editEvent"
      :joinEvent="joinEvent"
      :leaveEvent="leaveEvent"
      :deleteEvent="deleteEvent"
      :isParticipating="isParticipating"
      :getStatusText="getStatusText"
      :getStatusType="getStatusType"
      :formatDateTime="formatDateTime"
      v-model:showDetailDialog="showDetailDialog"
    />

    <!-- 删除确认弹窗 -->
    <BaseModal v-model="showDeleteConfirm" title="确认删除">
      <div class="confirm-dialog">
        <div class="confirm-dialog__icon" aria-hidden="true">
          <svg
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          >
            <path d="M12 9v4M12 17h.01" />
            <path
              d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </div>
        <p class="confirm-dialog__text">确定删除此任务？此操作不可撤销。</p>
        <div class="confirm-dialog__actions">
          <button class="btn btn--ghost" @click="showDeleteConfirm = false">取消</button>
          <button class="btn btn--danger" @click="confirmDelete">确认删除</button>
        </div>
      </div>
    </BaseModal>
  </div>
</template>

<script setup>
import RouteScene from '@/components/common/RouteScene.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import CalendarHeader from '@/components/calendar/CalendarHeader.vue'
import CalendarGrid from '@/components/calendar/CalendarGrid.vue'
import EventFormModal from '@/components/calendar/EventFormModal.vue'
import EventDetailModal from '@/components/calendar/EventDetailModal.vue'
import '@/styles/exploration.css'
import { useCalendarPage } from '@/composables/useCalendarPage'

const page = useCalendarPage()
const {
  showAddDialog, showDetailDialog, showDeleteConfirm, editingEvent, signupClosed, selectedEvent,
  eventForm, viewMode, viewModes, weekDays, loading, error, filteredEvents, isAdmin, formattedDate,
  calendarDays, loadData, setViewMode, goToday, goNext, goPrev, selectEvent, editEvent,
  openCreateDialog, saveEvent, joinEvent, leaveEvent, deleteEvent, confirmDelete, isParticipating,
  getStatusVariant, getStatusText, getStatusType, formatTime, formatDateTime
} = page
defineExpose(page)
</script>

<style scoped>
@media (max-width: 700px) {
  .confirm-dialog__actions {
    flex-wrap: wrap;
  }
}
.confirm-dialog {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--space-4);
  gap: var(--space-4);
}

.confirm-dialog__icon {
  color: var(--color-status-warning);
}

.confirm-dialog__text {
  font-size: var(--text-md);
  color: var(--color-text-body);
  line-height: 1.6;
}

.confirm-dialog__actions {
  display: flex;
  gap: var(--space-3);
}

.confirm-dialog .btn {
  padding: var(--space-2) var(--space-5);
  border-radius: var(--radius-md);
  font-size: var(--text-sm);
  cursor: pointer;
  transition: all var(--motion-duration-normal) var(--motion-ease-smooth);
}

.confirm-dialog .btn--ghost {
  background: transparent;
  border: 1px solid var(--color-border-hover);
  color: var(--color-text-heading);
}

.confirm-dialog .btn--ghost:hover {
  border-color: var(--color-accent);
}

.confirm-dialog .btn--danger {
  background: var(--color-status-danger);
  border: 1px solid var(--color-status-danger);
  color: #fff;
}

.confirm-dialog .btn--danger:hover {
  opacity: 0.85;
}
</style>
