<template>
  <div v-if="loading" class="state-sheet" role="status">正在读取活动日程…</div>
  <div v-else-if="error" class="state-sheet" role="alert">
    <p>{{ error }}</p>
    <button type="button" class="sheet-button" @click="loadData">重试</button>
  </div>
  <template v-else>
    <div v-if="viewMode === 'month'" class="month-view">
      <div class="month-header">
        <div v-for="day in weekDays" :key="day" class="week-day">{{ day }}</div>
      </div>
      <div class="month-grid">
        <div
          v-for="day in calendarDays"
          :key="day.date.toDateString()"
          class="day-cell"
          :class="{
            'other-month': !day.isCurrentMonth,
            'has-events': day.events.length,
            'is-today': day.isToday
          }"
        >
          <span class="day-number" :aria-current="day.isToday ? 'date' : undefined">
            {{ day.date.getDate() }}
          </span>
          <button
            v-for="event in day.events"
            :key="event.id"
            type="button"
            class="event-dot"
            :class="'event-' + (event.status || 'upcoming')"
            :title="event.title"
            :aria-label="formatTime(event.startTime) + ' ' + event.title"
            @click="selectEvent(event)"
          >
            <span>{{ event.title }}</span>
            <time :datetime="event.startTime">
              {{ formatTime(event.startTime).split(' ')[1] }}
            </time>
          </button>
        </div>
      </div>
    </div>
    <div v-else class="list-view">
      <h3>任务列表</h3>
      <article v-for="event in filteredEvents" :key="event.id" class="event-profile">
        <div class="event-time">
          <time :datetime="event.startTime">{{ formatTime(event.startTime) }}</time>
          <span :class="'event-' + getStatusVariant(event.status)">
            {{ getStatusText(event.status) }}
          </span>
        </div>
        <div class="event-summary">
          <h4>
            <button type="button" @click="selectEvent(event)">
              {{ event.title.toUpperCase() }}
              <span aria-hidden="true">↗</span>
            </button>
          </h4>
          <p>{{ event.description }}</p>
          <div class="event-meta-row">
            <span>{{ event.location || '未指定' }}</span>
            <span>
              {{ event.participantCount ?? event.participants?.length ?? 0 }} 人参与
            </span>
          </div>
        </div>
        <div class="event-actions">
          <span v-if="signupClosed(event)" class="signup-closed" role="status">报名已截止</span>
          <button
            type="button"
            class="sheet-button"
            v-else-if="!isParticipating(event)"
            @click="joinEvent(event.id)"
          >
            报名参加
          </button>
          <button type="button" class="sheet-button" v-else @click="leaveEvent(event.id)">
            取消报名
          </button>
        </div>
      </article>
    </div>
    <p v-if="!filteredEvents.length" class="calendar-note" role="status">
      本月暂无活动任务，可以切换月份查看其他日程。
    </p>
    <p v-else-if="viewMode === 'month'" class="calendar-note">
      本月 {{ filteredEvents.length }} 项活动。选择日历上的活动查看详情，或切换到列表浏览。
    </p>
  </template>
</template>

<script setup>
defineProps([
  'signupClosed', 'viewMode', 'weekDays', 'loading', 'error', 'filteredEvents', 'calendarDays',
  'loadData', 'selectEvent', 'joinEvent', 'leaveEvent', 'isParticipating', 'getStatusVariant',
  'getStatusText', 'formatTime'
])
</script>

<style scoped>
.state-sheet {
  display: grid;
  justify-items: center;
  gap: 1rem;
  padding: clamp(2rem, 7vw, 7rem) 1.5rem;
  background: white;
  text-align: center;
  overflow-wrap: anywhere;
}
.month-grid,
.month-header {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}
.month-header {
  background: #284b6e;
  color: #f0faff;
  padding-block: 0.68rem;
}
.week-day {
  text-align: center;
  font-weight: 600;
  font-size: 0.85rem;
}
.week-day:first-child,
.week-day:last-child {
  color: #ffdb9f;
}
.month-grid {
  background: #c9dce3;
  gap: 1px;
  padding: 1px;
}
.day-cell {
  padding: 0.45rem;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.35rem;
  min-height: clamp(5rem, 7.2vw, 7.2rem);
  background: white;
}
.day-cell.other-month {
  color: #5c7180;
  background: #eff5f7;
}
.is-today {
  box-shadow: inset 0 0 0 2px var(--signal);
}
.day-number {
  display: grid;
  place-items: center;
  width: 1.8rem;
  height: 1.8rem;
  font: 500 0.87rem/1.2 var(--font-mono);
}
.is-today .day-number {
  background: var(--signal);
  color: white;
  border-radius: 50%;
}
.event-dot {
  display: block;
  text-align: left;
  padding: 0.4rem 0.45rem;
  width: 100%;
  min-height: 44px;
  overflow: hidden;
  font-size: 0.77rem;
  font-weight: 560;
  color: #164e79;
  background: #dfedff;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.event-dot time {
  display: none;
}
.event-ongoing,
.event-success {
  background: #d6f7ed;
  color: #126052;
}
.event-completed,
.event-default {
  background: #e8edf3;
  color: #445563;
}
.event-cancelled,
.event-danger {
  background: #ffebea;
  color: #993b32;
}
.event-dot:hover {
  box-shadow: inset 0 0 0 1px currentColor;
}
.calendar-note {
  color: var(--secondary);
  font-size: 0.9rem;
  margin-top: 1rem;
}
.list-view h3 {
  margin: 0 0 1rem;
}
.event-profile {
  display: grid;
  grid-template-columns: 0.48fr minmax(0, 2fr) auto;
  align-items: center;
  padding: 1.4rem;
  background: white;
  gap: 1.4rem;
}
.event-profile + .event-profile {
  border-top: 1px dashed var(--rule);
}
.event-time,
.event-summary {
  overflow-wrap: anywhere;
}
.event-time {
  display: grid;
  gap: 0.4rem;
  justify-items: start;
}
.event-time time {
  font: 600 0.95rem/1.5 var(--font-mono);
}
.event-time span {
  font-size: 0.8rem;
  padding: 0.17rem 0.45rem;
}
.event-time .event-primary {
  color: #17456f;
  background: #e0eefb;
}
.event-summary h4 button {
  text-align: left;
  min-height: 44px;
  font-size: 1.12rem;
  font-weight: 640;
}
.event-summary h4 button:hover {
  color: var(--signal);
  text-decoration: underline;
}
.event-summary p {
  font-size: 0.94rem;
  color: var(--secondary);
}
.event-meta-row {
  display: flex;
  gap: 1rem;
  flex-wrap: wrap;
  color: var(--signal);
  font-size: 0.85rem;
  margin-top: 0.7rem;
}
@media (max-width: 800px) {
  .day-cell {
    min-height: 3.8rem;
    padding: 0.3rem 0.2rem;
    align-items: center;
  }
  .event-dot {
    text-align: center;
    padding-inline: 0;
    font-size: 0.68rem;
  }
  .event-dot span {
    display: none;
  }
  .event-dot time {
    display: block;
    font-family: var(--font-mono);
  }
  .event-profile {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
  }
  .event-time {
    display: flex;
    justify-content: space-between;
  }
  .event-actions {
    justify-self: start;
  }
}
@media (max-width: 410px) {
  .event-dot {
    font-size: 0.63rem;
  }
}
</style>
