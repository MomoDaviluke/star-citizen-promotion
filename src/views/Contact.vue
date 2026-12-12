<template>
  <div class="contact-page">
    <RouteScene
      heading-id="contact-title"
      title="联系我们"
      eyebrow="第四舰队"
      code="COMMUNICATIONS"
      tone="ice"
      image="/images/sc/sc-contact-1440.webp"
      mobile-image="/images/sc/sc-contact-640.webp"
      summary="想找飞行搭档、约一次联飞，还是跟进申请？"
    >
      <div class="direct-channels">
        <DiscordInvite />
        <a v-if="siteConfig.siteInfo.email" :href="'mailto:' + siteConfig.siteInfo.email">写邮件 ↗</a>
        <RouterLink to="/application-status">凭回执查进度</RouterLink>
      </div>
    </RouteScene>
    <div class="explore-sheet">
      <section class="sheet-wrap contact-grid" aria-labelledby="contact-channels">
        <div class="contact-channels">
          <h2 id="contact-channels">社群频道</h2>
          <article v-for="channel in channels" :key="channel.name" class="channel-card">
            <div class="channel-card__icon" aria-hidden="true" v-html="channel.icon"></div>
            <div class="channel-card__info">
              <h3 class="channel-card__name">{{ channel.name }}</h3>
              <p class="channel-card__desc">{{ channel.description }}</p>
            </div>
            <DiscordInvite v-if="channel.discord" class="sheet-link" />
            <span v-else class="channel-unavailable">暂无公开链接</span>
          </article>
        </div>
        <aside class="contact-info-area">
          <svg viewBox="0 0 310 64" fill="none" stroke="currentColor" aria-hidden="true">
            <path
              opacity=".25"
              d="M0 8h310M0 32h310M0 56h310M30 0v64M95 0v64M160 0v64M225 0v64M290 0v64"
            />
            <path
              stroke-width="1.7"
              d="M0 32h50l11-12 9 28 15-41 11 25h52l11-12 10 28 14-41 12 25h115"
            />
          </svg>
          <h2 class="contact-info__title">合作与咨询</h2>
          <p>旧申请或遗失回执，请私信招募组核实。不要在公开频道发布邮箱或回执。</p>
          <p>战队合作、媒体采访或其他事务，可以通过 Discord 或邮件联系我们。</p>
          <dl>
            <div>
              <dt>
                邮箱
                <span>EMAIL</span>
              </dt>
              <dd>
                <a :href="'mailto:' + siteConfig.siteInfo.email">{{ siteConfig.siteInfo.email }}</a>
              </dd>
            </div>
            <div>
              <dt>
                回复时间
                <span>RESPONSE TIME</span>
              </dt>
              <dd>通常 24 小时内回复</dd>
            </div>
            <div>
              <dt>
                活跃时段
                <span>ACTIVE HOURS</span>
              </dt>
              <dd>每日 18:00 - 02:00 CST</dd>
            </div>
          </dl>
        </aside>
      </section>
      <section class="contact-form-section" aria-labelledby="draft-title">
        <div class="sheet-wrap contact-form-wrap">
          <div class="contact-form__header">
            <span class="sheet-code" aria-hidden="true">MESSAGE DRAFT</span>
            <h2 id="draft-title">留言草稿</h2>
            <p id="draft-notice">
              站内发送暂未开放。你可以在这里整理留言，再复制到邮件或 Discord。草稿只保留在当前页面。
            </p>
          </div>
          <form class="contact-form" aria-describedby="draft-notice" @submit.prevent="handleSubmit">
            <div class="contact-form__row">
              <div class="form-group">
                <label class="form-label" for="contact-name">称呼</label>
                <input
                  id="contact-name"
                  v-model="form.name"
                  class="form-input"
                  type="text"
                  placeholder="你的名称"
                  required
                  maxlength="50"
                />
              </div>
              <div class="form-group">
                <label class="form-label" for="contact-email">邮箱</label>
                <input
                  id="contact-email"
                  v-model="form.email"
                  class="form-input"
                  type="email"
                  placeholder="your@email.com"
                  required
                />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="contact-subject">主题</label>
              <input
                id="contact-subject"
                v-model="form.subject"
                class="form-input"
                type="text"
                placeholder="合作咨询 / 活动邀请 / 其他"
                required
                maxlength="100"
              />
            </div>
            <div class="form-group">
              <label class="form-label" for="contact-message">留言内容</label>
              <textarea
                id="contact-message"
                v-model="form.message"
                class="form-input form-input--textarea"
                placeholder="请描述你的需求..."
                required
                rows="5"
                maxlength="1000"
              ></textarea>
            </div>

            <button type="submit" class="contact-form__submit sheet-button">预览留言</button>
            <div v-if="formStatus" class="contact-form__status" role="status">
              <strong>{{ formStatus.message }}</strong>
              <p>{{ form.subject }}</p>
              <p>{{ form.message }}</p>
              <p>{{ form.name }} · {{ form.email }}</p>
            </div>
          </form>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import RouteScene from '@/components/common/RouteScene.vue'
import DiscordInvite from '@/components/common/DiscordInvite.vue'
import { siteConfig } from '@/config/site.config'
import '@/styles/exploration.css'
const channels = ref([
  {
    name: 'Discord',
    discord: true,
    description: '加入我们的 Discord 服务器，实时沟通，参与活动。',
    icon: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 4a18 18 0 0 0-4.5-1.5l-.5 1a16 16 0 0 1 3.5 1l1.5-.5z"/><path d="M5 4a18 18 0 0 1 4.5-1.5l.5 1a16 16 0 0 0-3.5 1L5 4z"/><path d="M5 20a18 18 0 0 0 4.5 1.5l.5-1a16 16 0 0 1-3.5-1L5 20z"/><path d="M19 20a18 18 0 0 1-4.5 1.5l-.5-1a16 16 0 0 0 3.5-1l1.5.5z"/><circle cx="9" cy="13" r="1.5" fill="currentColor"/><circle cx="15" cy="13" r="1.5" fill="currentColor"/><path d="M7 5C4 6 3 10 3 14a8 8 0 0 0 3 1"/><path d="M17 5c3 1 4 5 4 9a8 8 0 0 1-3 1"/></svg>'
  },
  {
    name: 'QQ 群',
    description: '国内玩家的主要沟通平台，方便日常交流。',
    icon: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c-3.5 0-6 2.5-6 6 0 1-1 2-1 4 0 .8.5 1.5 1.5 1.5L7 17l2-1c1 .5 2 .5 3 .5s2 0 3-.5l2 1 .5-2.5c1 0 1.5-.7 1.5-1.5 0-2-1-3-1-4 0-3.5-2.5-6-6-6z"/><circle cx="9.5" cy="11" r="1" fill="currentColor"/><circle cx="14.5" cy="11" r="1" fill="currentColor"/><path d="M10 14c.5.5 1.2.8 2 .8s1.5-.3 2-.8"/></svg>'
  },
  {
    name: 'Bilibili',
    description: '观看我们的舰队战视频和活动回放。',
    icon: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M7 4l3 3M17 4l-3 3"/><circle cx="9" cy="14" r="1" fill="currentColor"/><circle cx="15" cy="14" r="1" fill="currentColor"/><path d="M9.5 16c.5.5 1.2.8 2 .8s1.5-.3 2-.8"/></svg>'
  }
])

const form = ref({ name: '', email: '', subject: '', message: '' })
const formStatus = ref(null)
function handleSubmit() {
  formStatus.value = { type: 'draft', message: '仅供预览，消息未发送。' }
}
</script>
<style scoped>
.direct-channels { margin-top: .75rem; display: flex; align-items: center; flex-wrap: wrap; gap: .35rem 1rem; }
.direct-channels a { display: inline-flex; align-items:center; min-height: 44px; color: var(--scene-accent); font-weight: 650; text-decoration: underline; text-underline-offset: .25em; }
.direct-channels a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
.contact-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(18rem, 0.85fr);
  gap: clamp(2rem, 5.2vw, 6rem);
  align-items: start;
}
.contact-channels h2 {
  margin-bottom: 1.4rem;
}
.channel-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 1.3rem;
  padding-block: 1.5rem;
  border-top: 1px solid var(--rule);
}
.channel-card__icon {
  width: 3.1rem;
  height: 3.1rem;
  display: grid;
  place-items: center;
  color: var(--signal);
  background: #d2e8ec;
}
.channel-card__icon :deep(svg) {
  width: 2rem;
  height: 2rem;
}
.channel-card__desc,
.contact-form__header p {
  color: var(--secondary);
  font-size: 0.93rem;
  line-height: 1.8;
  margin-top: 0.48rem;
}
.channel-unavailable {
  color: #536976;
  font-size: 0.8rem;
}
.contact-info-area {
  background: linear-gradient(135deg, #204353, #285380);
  color: #f4fcff;
  padding: clamp(1.4rem, 2.6vw, 2.6rem);
  overflow-wrap: anywhere;
}
.contact-info-area > svg {
  display: block;
  width: 100%;
  max-height: 3.7rem;
  color: #7bf0ff;
  margin-bottom: 1.4rem;
}
.contact-info-area h2 {
  font-size: 1.55rem;
}
.contact-info-area p {
  font-size: 0.9rem;
  color: #d0e5f5;
  margin: 0.6rem 0 1.35rem;
}
.contact-info-area dl > div {
  padding-block: 0.7rem;
  border-top: 1px solid #83abc0a1;
}
.contact-info-area dt {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  color: #d0e5f5;
  font-size: 0.76rem;
}
.contact-info-area dt span {
  font: 0.7rem/1.5 var(--font-mono);
  letter-spacing: 0.1em;
}
.contact-info-area dd {
  font-size: 0.93rem;
  margin: 0.35rem 0 0;
}
.contact-info-area a {
  color: #a5f8ff;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  text-decoration: underline;
  text-underline-offset: 0.25rem;
}
.contact-info-area a:focus-visible {
  outline-color: #a5f8ff;
}
.contact-form-section {
  background: #fff;
  border-top: 1px solid var(--rule);
}
.contact-form-wrap {
  display: grid;
  grid-template-columns: minmax(0, 0.7fr) minmax(0, 1.3fr);
  gap: clamp(2rem, 5vw, 6rem);
}
.contact-form,
.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-width: 0;
}
.contact-form {
  gap: 1rem;
}
.contact-form__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}
.form-label {
  font-size: 0.87rem;
  color: var(--ink);
  font-weight: 600;
}
.form-input {
  min-width: 0;
  min-height: 46px;
  width: 100%;
  padding: 0.67rem 0.8rem;
  background: #f5fafb;
  color: var(--ink);
  border: 1px solid #92acb7;
  font: 400 1rem/1.5 var(--exp-sans);
  border-radius: 0;
}
.form-input::placeholder {
  color: #56707b;
}
.form-input--textarea {
  resize: vertical;
}
.contact-form__submit {
  align-self: flex-start;
  padding-inline: 1.5rem;
}
.contact-form__status {
  background: var(--paper);
  padding: 1.25rem;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  color: var(--ink);
}
.contact-form__status p {
  margin-top: 0.6rem;
}
@media (max-width: 850px) {
  .contact-grid,
  .contact-form-wrap {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.4rem;
  }
  .contact-channels h2 {
    margin-bottom: 1rem;
  }
}
@media (max-width: 550px) {
  .channel-card {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.6rem 0.9rem;
    padding-block: 1rem;
  }
  .channel-card__icon {
    width: 2.8rem;
    height: 2.8rem;
    align-self: start;
  }
  .channel-card :is(.sheet-link, .channel-unavailable) {
    grid-column: 2;
    justify-self: start;
  }
  .contact-form__row {
    grid-template-columns: minmax(0, 1fr);
  }
  .contact-form__submit {
    width: 100%;
  }
}
</style>
