<template>
  <div>
    <RouteScene
      heading-id="privacy-title"
      title="隐私说明"
      eyebrow="第四舰队"
      code="PRIVACY"
      tone="ice"
      image="/images/sc/sc-contact-1440.webp"
      mobile-image="/images/sc/sc-contact-640.webp"
      summary="提交申请或创建账号前，了解我们会保存哪些信息。"
    />
    <div class="explore-sheet">
      <article class="sheet-wrap privacy-copy">
        <h2>申请与账号</h2>
        <p>我们使用入队申请表中的游戏名、邮箱和你填写的其他资料审核申请、联系你。账号邮箱用于登录和账号管理。</p>
        <p>申请回执只在提交成功时显示一次。服务器保存的是 64 位十六进制的 SHA-256 摘要，用于核对查询凭证。请妥善保存回执原文，不要发给他人。</p>
        <h2>访问与故障排查</h2>
        <p>我们通过匿名页面访问统计和 Web Vitals 性能指标了解加载速度与操作体验。启用 Sentry 时，我们还会发送脱敏错误报告，并可能采集遮蔽文字和媒体的会话回放，用于排查故障。</p>
        <h2>保留、更正与删除</h2>
        <p>我们不出售个人信息。申请和账号资料按审核、跟进及账号服务所需时间保留，访问和错误记录用于性能分析与故障排查。</p>
        <p>
          如需更正或删除资料，请发邮件至
          <a :href="'mailto:' + siteConfig.siteInfo.email">{{ siteConfig.siteInfo.email }}</a>
          或通过<RouterLink to="/contact">联系舰队</RouterLink>说明请求。我们会先核实身份，请勿提供密码或回执原文。
        </p>
      </article>
    </div>
  </div>
</template>

<script setup>
import RouteScene from '@/components/common/RouteScene.vue'
import { siteConfig } from '@/config/site.config'
</script>

<style scoped>
.privacy-copy {
  max-width: 46rem;
  padding-block: clamp(2rem, 6vw, 5rem);
  line-height: 1.9;
  overflow-wrap: anywhere;
}
.privacy-copy h2:not(:first-child) { margin-top: 2rem; }
.privacy-copy p { margin-top: 0.75rem; }
.privacy-copy a { color: inherit; text-decoration: underline; }
</style>
