<template>
  <details class="boss-release" :class="{ compact }" data-testid="cn-boss-release">
    <summary class="heading" :title="CN_BOSS_RELEASE_SCOPE.title">
      <template v-if="compact">场景与样例</template>
      <template v-else><strong>{{ CN_BOSS_RELEASE_SCOPE.title }}</strong><span>场景与样例 · 开发预览</span></template>
    </summary>
    <div :class="{ 'examples-menu': compact }">
      <template v-if="compact">
        <strong>{{ CN_BOSS_RELEASE_SCOPE.title }}</strong>
        <p>静止单目标 · Boss 不攻击 · 2 米近身。加载样例会新建方案。</p>
      </template>
      <template v-else>
        <p>Boss 固定、不攻击，单目标、默认命中。支持普攻与增强普攻、重击、E、Q、入场及切出再入场。</p>
        <p>{{ CN_BOSS_RELEASE_SCOPE.deferred }} 完整队友与奇波效果不计入本版。</p>
      </template>
      <div class="examples">
        <button v-for="example in CN_BOSS_RELEASE_EXAMPLES" :key="example.id" type="button"
          :data-testid="`cn-boss-example-${example.id}`" @click="loadExample(example.id, $event)">{{ example.label }}</button>
        <button type="button" data-testid="cn-boss-example-empty" @click="loadExample('empty', $event)">新建空白小玉方案</button>
      </div>
      <details v-if="compact" class="guide">
        <summary>操作与数据来源</summary>
        <p>点击动作连续追加，拖入时按 20ms 对齐。普攻一次放置完整连段；单次入口可用于细调。</p>
        <p>Ctrl+点击多选，Shift+点击范围选择，Ctrl+滚轮缩放，Shift+滚轮横移。拖动时可按 Esc 取消。</p>
        <slot />
      </details>
      <template v-else>
        <p class="guide">选样例或插入动作 → 修改开始时间与培养装配 → 计算并查看报告。样例使用可编辑的参考面板；加载样例会新建方案，当前方案仍保留。</p>
        <p class="guide">输入采用 20ms 网格，含尾段观察的轴长须短于 40 秒。报告中的伤害、削韧、能量与 Buff 由同一计算核心生成。可保存、撤销及导入导出项目 JSON。</p>
        <p class="guide">普攻点击或拖入一次即放置当前状态下的整套连段；“单次普攻”用于细调。新连段自动整组选中，一次撤销即可撤回。标准动作名为主，技能名以小字显示。</p>
        <p class="guide">Ctrl+点击切换多选，Shift+点击按时间顺序选择范围。Ctrl+滚轮围绕鼠标缩放，Shift+滚轮横向滚动；拖动到边缘可继续滚动。快速追加及保存会等待当前连段规划完成。</p>
        <p class="guide">按住动作拖动时，显示边缘随当前位置变化，被抓住的动作保持在原行；高亮表示受影响动作。“预览／待确认”表示显示区间，实际执行时长与冲突由计算确认。松手提交一次，Esc取消本次拖动。</p>
      </template>
    </div>
  </details>
</template>
<script setup>
import { CN_BOSS_RELEASE_EXAMPLES, CN_BOSS_RELEASE_SCOPE } from '../../domain/cnBossRelease';
const props = defineProps({ compact: Boolean });
const emit = defineEmits(['load-example']);
function loadExample(id, event) {
  if (props.compact) event.currentTarget.closest('.boss-release').open = false;
  emit('load-example', id);
}
</script>
<style scoped>
.boss-release { margin: 8px 10px; padding: 10px 14px; border: 1px solid var(--line-strong); border-radius: var(--r-card); background: var(--surface); color: var(--ink); font-family: var(--f-sans); }
.heading { cursor: pointer; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.heading span { font-size: 12px; color: var(--muted); }
p { font-size: 13px; line-height: 1.6; margin: 9px 0; color: var(--body); } .guide { color: var(--muted); }
.examples { display: flex; flex-wrap: wrap; gap: 8px; }
button { padding: 7px 11px; border-radius: var(--r-btn); border: 1px solid var(--line-strong); background: var(--panel); color: var(--ink); cursor: pointer; font-size: 12px; }
button:hover { border-color: var(--focus); color: var(--focus); }
@media (max-width: 600px) { .boss-release { margin: 10px; padding: 12px; } .examples { display: grid; } }
.boss-release.compact { position: relative; margin: 0; padding: 0; background: var(--surface); border-color: var(--line-strong); }
.compact > summary { display: block; padding: 4px 8px; font-size: 12px; white-space: nowrap; list-style: none; color: var(--ink); }
.compact > summary::-webkit-details-marker { display: none; }
.examples-menu {
  position: absolute;
  z-index: 30;
  top: calc(100% + 5px);
  right: 0;
  width: min(360px, calc(100vw - 16px));
  max-height: calc(100dvh - 110px);
  padding: 12px;
  overflow: auto;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-card);
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 10px 28px var(--overlay-backdrop);
}
.examples-menu p { overflow-wrap: anywhere; }
.examples-menu .guide { margin-top: 10px; font-size: 12px; }
.examples-menu .guide summary { cursor: pointer; }
</style>
