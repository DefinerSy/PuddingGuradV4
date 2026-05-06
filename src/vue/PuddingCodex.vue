<script setup lang="ts">
import type { EnemyInfo, PuddingInfo } from "../gameData";

defineProps<{
  puddings: PuddingInfo[];
  enemies: EnemyInfo[];
}>();
</script>

<template>
  <section class="vue-codex" aria-label="Vue 规则图鉴">
    <div class="codex-heading">
      <span>Vue 图鉴</span>
      <strong>布丁与幽灵手册</strong>
    </div>

    <div class="codex-block">
      <h3>基础布丁</h3>
      <article v-for="pudding in puddings" :key="pudding.kind" class="codex-item">
        <div class="codex-orb" :style="{ background: pudding.color, boxShadow: `0 0 18px ${pudding.color}` }" />
        <div>
          <header>
            <strong>{{ pudding.name }}</strong>
            <span>{{ pudding.cost }} 金币</span>
          </header>
          <p><b>地面:</b> {{ pudding.groundSkill }}</p>
          <p><b>命中:</b> {{ pudding.projectileSkill }}</p>
        </div>
      </article>
    </div>

    <div class="codex-block">
      <h3>基础敌人</h3>
      <article v-for="enemy in enemies" :key="enemy.kind" class="codex-item ghost">
        <div class="codex-orb ghost-orb" :style="{ background: enemy.color }" />
        <div>
          <header>
            <strong>{{ enemy.name }}</strong>
            <span>{{ enemy.attack }}</span>
          </header>
          <p>{{ enemy.description }}</p>
          <small>生命 {{ enemy.hp }} / 速度 {{ enemy.speed }}</small>
        </div>
      </article>
    </div>
  </section>
</template>
