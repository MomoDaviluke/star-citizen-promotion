<template>
  <!-- All three optical planes belong to the scenery, never to the controls or text. -->
  <div class="cinema-atmosphere" aria-hidden="true">
    <div class="cinema-atmosphere__depth"><div class="cinema-atmosphere__dust"></div></div>
    <div class="cinema-atmosphere__mist"></div>
    <div class="cinema-atmosphere__beam"></div>
    <div class="cinema-atmosphere__glint"></div>
  </div>
</template>

<style scoped>
.cinema-atmosphere {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  isolation: isolate;
  mix-blend-mode: screen;
}
.cinema-atmosphere__depth {
  position: absolute;
  inset: 0;
  overflow: hidden;
  mask-image: linear-gradient(105deg, transparent 4%, #0009 22%, black 67%, #000a);
}
.cinema-atmosphere__dust {
  position: absolute;
  inset: -4%;
  background: url('/images/dockyard/cinematic-dust.svg') 42% 8% / min(100vw, 1100px) auto;
  opacity: 0.55;
}
.cinema-atmosphere__mist {
  position: absolute;
  inset: -4%;
  background:
    radial-gradient(ellipse at 65% 68%, #689aac55, transparent 45%),
    url('/images/dockyard/projection-nebula.webp') 85% 48% / 94% auto no-repeat;
  mix-blend-mode: screen;
  opacity: 0.55;
  mask-image: linear-gradient(0deg, transparent 0%, black 20% 70%, transparent 98%);
}
.cinema-atmosphere__beam {
  position: absolute;
  inset: -40% -16%;
  background: linear-gradient(
    112deg,
    transparent 38%,
    #acd9f400 45%,
    #d4edfb23 48.4%,
    #a2d5ef42 50.2%,
    #dff9ff91 50.42%,
    #b4e6ff26 50.72%,
    transparent 54%
  );
  mix-blend-mode: screen;
  opacity: 0;
}
.cinema-atmosphere__glint {
  position: absolute;
  left: 54%;
  right: -12%;
  top: 53%;
  height: 3px;
  background: linear-gradient(90deg, transparent, #edf9ff80 44%, #bbdffde8 64%, transparent);
  box-shadow: 0 0 16px #86d5fe88;
  transform: rotate(-13deg);
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .cinema-atmosphere__dust {
    animation: cinema-stars 4.6s cubic-bezier(0.2, 0.65, 0.25, 1) both;
  }
  .cinema-atmosphere__mist {
    animation: cinema-atmosphere 4.6s cubic-bezier(0.18, 0.66, 0.2, 1) both;
  }
  .cinema-atmosphere__beam {
    animation: cinema-pass 3.7s cubic-bezier(0.38, 0.05, 0.28, 0.98) 0.12s both;
  }
  .cinema-atmosphere__glint {
    animation: cinema-glint 2.9s ease-out 0.65s both;
  }
}
@keyframes cinema-stars {
  from {
    transform: translate3d(-0.9%, 1%, 0) scale(1.075);
    opacity: 0.22;
  }
  to {
    transform: none;
    opacity: 0.55;
  }
}
@keyframes cinema-atmosphere {
  0% {
    transform: translate3d(4%, 1.4%, 0) scale(1.05);
    opacity: 0.18;
  }
  42% {
    opacity: 0.67;
  }
  100% {
    transform: none;
    opacity: 0.55;
  }
}
@keyframes cinema-pass {
  0% {
    transform: translateX(-52%);
    opacity: 0;
  }
  24% {
    opacity: 0.9;
  }
  65% {
    opacity: 0.64;
  }
  100% {
    transform: translateX(48%);
    opacity: 0;
  }
}
@keyframes cinema-glint {
  0% {
    transform: translateX(-9%) rotate(-13deg) scaleX(0.2);
    opacity: 0;
  }
  35% {
    opacity: 0.74;
  }
  100% {
    transform: translateX(8%) rotate(-13deg) scaleX(1.24);
    opacity: 0;
  }
}
@media (max-width: 640px) {
  .cinema-atmosphere__mist {
    background-image:
      radial-gradient(ellipse at 73% 42%, #689aac44, transparent 50%),
      url('/images/dockyard/projection-nebula-mobile.webp');
    background-position: center 10%;
    background-size:
      100% 72%,
      100% auto;
  }
  .cinema-atmosphere__depth {
    mask-image: linear-gradient(0deg, transparent 15%, black 63%);
  }
  .cinema-atmosphere__glint {
    top: 31%;
    left: 38%;
  }
  .cinema-atmosphere__dust {
    background-size: 690px;
  }
}
</style>
