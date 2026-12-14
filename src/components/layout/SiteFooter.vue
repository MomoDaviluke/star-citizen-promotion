<template>
  <footer class="site-footer">
    <div class="site-footer__inner container">
      <!-- Brand -->
      <div class="site-footer__brand">
        <div class="site-footer__logo">
          <span class="site-footer__logo-white">STELLAR</span>
          <span class="site-footer__logo-cyan">NEXUS</span>
        </div>
        <p class="site-footer__desc">星际公民玩家组织 · 第四舰队</p>

      </div>

      <!-- Navigation -->
      <div class="site-footer__links">
        <h4 class="site-footer__heading">站内导航</h4>
        <nav class="site-footer__nav" aria-label="页脚导航">
          <router-link to="/">首页</router-link>
          <router-link to="/about">关于</router-link>
          <router-link to="/fleet">舰队</router-link>
          <router-link to="/members">成员</router-link>
          <router-link to="/join">加入</router-link>
          <router-link to="/contact">联系</router-link>
          <router-link to="/privacy">隐私说明</router-link>
          <router-link v-if="authStore.isAuthenticated" to="/profile">个人中心</router-link>
          <router-link v-else to="/login">登录</router-link>
        </nav>
      </div>

      <!-- Channels -->
      <div class="site-footer__links">
        <h4 class="site-footer__heading">社群频道</h4>
        <div class="site-footer__nav">
          <a
            v-for="channel in channels"
            :key="channel.label"
            :href="channel.href"
            target="_blank"
            rel="noopener noreferrer"
            @click="handleChannelClick(channel)"
          >
            {{ channel.label }}
          </a>
        </div>
      </div>
    </div>

    <!-- Bottom -->
    <div class="site-footer__bottom container">
      <div class="site-footer__divider"></div>
      <p class="site-footer__copyright">&copy; {{ year }} Stellar Nexus. All rights reserved.</p>
      <p v-if="siteConfig.siteInfo.icp?.trim()" class="site-footer__icp site-footer__copyright">
        {{ siteConfig.siteInfo.icp }}
      </p>
      <p class="site-footer__disclaimer">
        Stellar Nexus 是《星际公民》非官方玩家组织网站，与 Cloud Imperium Games 无关联。游戏素材权利归各权利人所有。
      </p>
    </div>
  </footer>
</template>

<script setup>
import { siteConfig } from '../../config/site.config.js'
import { trackEvent } from '../../services/analyticsService.js'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
const year = new Date().getFullYear()
const channels = [
  { label: 'Discord', href: siteConfig.siteInfo.discord || '#' },
  { label: 'QQ 群', href: siteConfig.siteInfo.qqGroup ? `https://qm.qq.com/cgi-bin/qm/qr?k=${siteConfig.siteInfo.qqGroup}` : '#' },
  { label: 'Bilibili', href: siteConfig.contact.socialLinks.find((l) => l.platform === 'bilibili')?.url || '#' }
].filter(channel => channel.href !== '#')

/**
 * 外链点击埋点
 * @description 记录 Discord/QQ 群等社群渠道的引流点击，验证社群闭环
 */
function handleChannelClick(channel) {
  if (channel.href === '#') return
  trackEvent('external_link_click', { channel: channel.label })
}
</script>

<style scoped>
.site-footer { background: var(--exp-paper); color: var(--exp-ink); border-top: 1px solid var(--exp-line); font-family: var(--exp-sans); }
.site-footer__inner,.site-footer__bottom { width: min(calc(100% - 2 * var(--exp-gutter)),var(--exp-width)); max-width: none; margin-inline: auto; padding-inline: 0; }
.site-footer__inner { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 2rem; padding-block: clamp(2.6rem,5vw,5rem) 2rem; }
.site-footer__logo { display: flex; gap: .3em; font: 660 clamp(1.25rem,2.6vw,2.35rem)/1.1 var(--exp-sans); letter-spacing: -.05em; }
.site-footer__desc,.site-footer__heading { color: var(--exp-muted); margin: .65rem 0 0; font-size: .83rem; }
.site-footer__heading { margin: 0 0 .6rem; font-weight: 600; }
.site-footer__nav { display: flex; flex-wrap: wrap; gap: .1rem .95rem; }
.site-footer a { display: inline-flex; align-items: center; min-height: 42px; text-decoration: none; color: var(--exp-ink); font-size: .9rem; }
.site-footer a:hover { text-decoration: underline; }.site-footer a:focus-visible { outline: 2px solid var(--exp-accent); outline-offset: 2px; }
.site-footer__bottom { padding-block: 1rem 1.55rem; border-top: 1px solid var(--exp-line); display: flex; flex-wrap: wrap; justify-content: space-between; gap: .35rem 1rem; }
.site-footer__bottom p { margin: 0; color: var(--exp-muted); font-size: .75rem; line-height: 1.6; }
.site-footer__divider { display: none; }
@media(max-width:660px) { .site-footer__inner { grid-template-columns: 1fr 1fr; gap: 1.35rem; }.site-footer__brand { grid-column: 1 / -1; } }
</style>
