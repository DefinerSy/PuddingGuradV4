<script setup lang="ts">
import type { EnemyInfo, FusionRecipe, PuddingInfo } from "../gameData";

defineProps<{
  puddings: PuddingInfo[];
  enemies: EnemyInfo[];
  fusionRecipes: FusionRecipe[];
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
          <p><b>炮台装填:</b> {{ pudding.cannonCooldownLabel }}</p>
        </div>
      </article>
    </div>

    <div class="codex-block">
      <h3>合成进化树</h3>
      <p class="codex-note">布丁落在已有布丁塔附近会合成，最多叠 3 个。配方按布丁组成决定，不受放入顺序影响。</p>
      <article v-for="recipe in fusionRecipes" :key="recipe.key" class="codex-item fusion">
        <div class="codex-orb" :style="{ background: recipe.color, boxShadow: `0 0 18px ${recipe.color}` }" />
        <div>
          <header>
            <strong>{{ recipe.name }}</strong>
            <span>{{ recipe.level }} 合成</span>
          </header>
          <small>{{ recipe.theme }}</small>
          <div v-if="recipe.skills?.length" class="skill-row" aria-label="技能类型">
            <span v-for="skill in recipe.skills" :key="`${recipe.key}-${skill}`">{{ skill }}</span>
          </div>
          <div class="ingredient-row" aria-label="合成材料">
            <span
              v-for="(kind, index) in recipe.ingredients"
              :key="`${recipe.key}-${index}`"
              :style="{ background: puddings.find((pudding) => pudding.kind === kind)?.color }"
            />
          </div>
          <ul>
            <li v-for="effect in recipe.effects" :key="effect">{{ effect }}</li>
          </ul>
          <p v-if="recipe.counters?.length" class="counter-line"><b>克制:</b> {{ recipe.counters.join(" / ") }}</p>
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
          <p v-if="enemy.counterHint" class="counter-line"><b>对策:</b> {{ enemy.counterHint }}</p>
          <small>生命 {{ enemy.hp }} / 速度 {{ enemy.speed }}</small>
        </div>
      </article>
    </div>
  </section>
</template>
