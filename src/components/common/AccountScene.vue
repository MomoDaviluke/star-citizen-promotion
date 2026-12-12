<template>
  <section
    class="account-scene"
    :class="{ 'account-scene--warm': warm, 'account-scene--wide': wide }"
    aria-labelledby="account-title"
  >
    <header class="account-scene__cover">
      <picture aria-hidden="true">
        <source media="(max-width: 700px)" :srcset="mobileImage" />
        <img :src="image" alt="" decoding="async" fetchpriority="high" />
      </picture>
      <div class="account-scene__heading">
        <p class="account-scene__kicker">
          <i aria-hidden="true"></i>
          第四舰队
          <span lang="en">{{ code }}</span>
        </p>
        <h1 id="account-title">{{ title }}</h1>
      </div>
    </header>
    <div class="account-scene__body">
      <slot />
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  code: { type: String, required: true },
  image: { type: String, required: true },
  mobileImage: { type: String, required: true },
  warm: Boolean,
  wide: Boolean
})
</script>

<style scoped>
/* The shot and the paper are a single spread. Controls stay off the photograph. */
.account-scene {
  --paper: #e5eff2;
  --ink: #173543;
  --muted: #405966;
  --rule: #afc1c6;
  --signal: #85e2e7;
  --accent: #11566c;
  --error: #922a24;
  --measure: min(calc(100% - 2 * var(--exp-gutter)), var(--exp-width));
  background: var(--paper);
  color: var(--ink);
  color-scheme: light;
  font-family: var(--exp-sans);
  min-height: calc(100svh - var(--header-h));
  display: grid;
  grid-template-columns: 51% minmax(0, 1fr);
  align-items: center;
}
.account-scene--warm {
  --paper: #f5efe4;
  --ink: #213746;
  --muted: #4d5960;
  --rule: #c9bfae;
  --signal: #ffcc8d;
}
.account-scene__cover {
  align-self: stretch;
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: end;
  min-height: 25rem;
  background: #122b3d;
  color: #f6fbff;
  border-inline-end: 4px solid var(--signal);
}
.account-scene__cover picture,
.account-scene__cover picture::after {
  position: absolute;
  inset: 0;
  z-index: -1;
}
.account-scene__cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: var(--account-position, 50% 50%);
}
.account-scene__cover picture::after {
  content: '';
  z-index: 0;
  background: linear-gradient(0deg, #061826f7, #0b2236bb 26%, transparent 62%);
}
.account-scene__heading {
  padding: clamp(2rem, 5vw, 5rem) var(--exp-gutter);
}
.account-scene__kicker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .75rem;
  color: var(--signal);
  font: 650 .85rem/1.5 var(--exp-sans);
  letter-spacing: .08em;
}
.account-scene__kicker i {
  height: .88rem;
  width: .21rem;
  margin-inline: .1rem 1rem;
  transform: skewX(-26deg);
  background: currentColor;
  box-shadow: .42rem 0, .84rem 0;
}
.account-scene__kicker span {
  border-inline-start: 1px solid #d2e6f388;
  padding-inline-start: .8rem;
  color: #e1eef4;
  font: 500 .78rem/1.3 var(--font-data, monospace);
  letter-spacing: .11em;
}
.account-scene h1 {
  color: inherit;
  font: 710 clamp(2.75rem, 5vw, 5rem)/1.1 var(--exp-sans);
  letter-spacing: -.035em;
  margin: .7rem 0 0;
}
.account-scene__body {
  width: min(25rem, calc(100% - 2 * var(--exp-gutter)));
  min-width: 0;
  margin-inline: auto;
  padding-block: clamp(1.8rem, 4vw, 4rem);
  overflow-wrap: anywhere;
}
.account-scene--wide {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  align-items: start;
}
.account-scene--wide .account-scene__cover {
  min-height: clamp(11rem, 15vw, 16rem);
  align-items: center;
  border-inline-end: 0;
  border-bottom: 3px solid var(--signal);
}
.account-scene--wide picture { left: 35%; }
.account-scene--wide picture::after { background: linear-gradient(90deg, #122b3d, transparent 60%); }
.account-scene--wide .account-scene__heading,
.account-scene--wide .account-scene__body {
  width: var(--measure);
  padding: clamp(1.6rem, 3vw, 3rem) 0;
  margin-inline: auto;
}
.account-scene--wide h1 { font-size: clamp(2.5rem, 4vw, 4.25rem); }

/* Only the account views slotted into this panel use these field and focus rules. */
.account-scene__body :deep(h2) {
  margin: 0 0 1.3rem;
  color: inherit;
  font: 680 clamp(1.45rem, 2.2vw, 2rem)/1.28 var(--exp-sans);
  letter-spacing: -.025em;
}
.account-scene__body :deep(form) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.1rem;
}
.account-scene__body :deep(.form-group) { display: grid; gap: .36rem; min-width: 0; }
.account-scene__body :deep(label) { font-size: .92rem; font-weight: 630; line-height: 1.45; }
.account-scene__body :deep(input) {
  width: 100%;
  min-width: 0;
  min-height: 48px;
  padding: .72rem .86rem;
  color: var(--ink);
  background: #fff;
  border: 1px solid #70868d;
  border-radius: 3px;
  font: 400 max(.94rem, 16px)/1.4 var(--exp-sans);
  transition: border-color 160ms;
}
.account-scene__body :deep(input::placeholder) { color: #526975; opacity: 1; }
.account-scene__body :deep(input:disabled) { color: var(--muted); background: #d8e3e6; opacity: 1; }
.account-scene__body :deep(input[aria-invalid="true"]) { border-color: var(--error); }
.account-scene__body :deep(.form-hint) { color: var(--muted); font-size: .84rem; line-height: 1.6; }
.account-scene__body :deep([role="alert"]) { color: var(--error); font-size: .9rem; font-weight: 570; }
.account-scene__body :deep(.form-message),
.account-scene__body :deep(.form-error-inline) {
  background: #fff4ee;
  border-inline-start: 3px solid currentColor;
  padding: .65rem .85rem;
}
.account-scene__body :deep(.form-hint[role="status"]) { color: #125843; font-weight: 650; }
.account-scene__body :deep(a) {
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: .26em;
  text-shadow: none;
  font-weight: 650;
}
.account-scene__body :deep(a:hover) { color: #0a3547; }
.account-scene__body :deep(.account-action) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .75rem;
  min-height: 48px;
  padding: .75rem 1.45rem;
  color: #fff;
  background: #123f50;
  border: 1px solid transparent;
  font: 650 .98rem/1.4 var(--exp-sans);
  letter-spacing: .055em;
  text-decoration: none;
  transition: background-color 160ms;
}
.account-scene__body :deep(.account-action:hover:not(:disabled)) { background: #0c5c73; color: #fff; }
.account-scene__body :deep(.account-action:disabled) { background: #486575; cursor: wait; }
.account-scene__body :deep(:is(input, button, a)) { scroll-margin-top: calc(var(--header-h) + 1rem); }
.account-scene__body :deep(:is(input, button, a):focus-visible) {
  outline: 3px solid #00617b;
  outline-offset: 3px;
  box-shadow: none;
}
.account-scene__body :deep(.account-alternate) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .5rem;
  margin-top: 1.45rem;
  padding-top: .75rem;
  border-top: 1px solid var(--rule);
  font-size: .92rem;
  color: var(--muted);
}
.account-scene__body :deep(.account-alternate a) {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
@media (max-width: 880px) {
  .account-scene {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    align-items: start;
  }
  .account-scene .account-scene__cover {
    min-height: clamp(9.5rem, 42vw, 15rem);
    border-inline-end: 0;
    border-bottom: 3px solid var(--signal);
    align-items: end;
  }
  .account-scene__cover picture { left: 0; }
  .account-scene__cover picture::after { background: linear-gradient(0deg, #071a2cfa, #0b2036bd 43%, transparent 92%); }
  .account-scene .account-scene__heading { width: var(--measure); padding: 1.35rem 0; margin-inline: auto; }
  .account-scene h1 { font-size: clamp(2.1rem, 8.2vw, 3rem); margin-top: .45rem; }
  .account-scene__body { width: min(30rem, var(--measure)); padding-block: 1.55rem 2rem; }
  .account-scene__body :deep(form) { gap: .95rem; }
}
</style>
