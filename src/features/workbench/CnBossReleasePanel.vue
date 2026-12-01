<template>
  <details class="boss-release" data-testid="cn-boss-release">
    <summary class="heading"><strong>{{ CN_BOSS_RELEASE_SCOPE.title }}</strong><span>场景与样例 · 开发预览</span></summary>
    <p>Boss 固定、不攻击，单目标、默认命中。支持普攻与增强普攻、重击、E、Q、入场及切出再入场。</p>
    <p>{{ CN_BOSS_RELEASE_SCOPE.deferred }} 完整队友与奇波效果不计入本版。</p>
    <div class="examples">
      <button v-for="example in CN_BOSS_RELEASE_EXAMPLES" :key="example.id" type="button"
        :data-testid="`cn-boss-example-${example.id}`" @click="$emit('load-example', example.id)">{{ example.label }}</button>
      <button type="button" data-testid="cn-boss-example-empty" @click="$emit('load-example', 'empty')">新建空白小玉方案</button>
    </div>
    <p class="guide">选样例或插入动作 → 修改开始时间与培养装配 → 计算并查看报告。样例使用可编辑的参考面板；加载样例会新建方案，当前方案仍保留。</p>
    <p class="guide">输入采用 20ms 网格，含尾段观察的轴长须短于 40 秒。报告中的伤害、削韧、能量与 Buff 由同一计算核心生成。可保存、撤销及导入导出项目 JSON。</p>
    <p class="guide">普攻点击或拖入一次即放置当前状态下的整套连段；“单次普攻”用于细调。新连段自动整组选中，一次撤销即可撤回。标准动作名为主，技能名以小字显示。</p>
    <p class="guide">Ctrl+点击切换多选，Shift+点击按时间顺序选择范围。Ctrl+滚轮围绕鼠标缩放，Shift+滚轮横向滚动；拖动到边缘可继续滚动。快速追加及保存会等待当前连段规划完成。</p>
    <p class="guide">按住动作拖动时，显示边缘随当前位置变化，被抓住的动作保持在原行；高亮表示受影响动作。“预览／待确认”表示显示区间，实际执行时长与冲突由计算确认。松手提交一次，Esc取消本次拖动。</p>
  </details>
</template>
<script setup>
import { CN_BOSS_RELEASE_EXAMPLES, CN_BOSS_RELEASE_SCOPE } from '../../domain/cnBossRelease';
defineEmits(['load-example']);
</script>
<style scoped>
.boss-release { margin: 8px 10px; padding: 10px 14px; border: 1px solid #425d59; border-radius: 6px; background: #192826; color: #e4f1ef; }
.heading { cursor: pointer; }
.heading { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; } .heading span { font-size: 12px; color: #a8c8c3; }
p { font-size: 13px; line-height: 1.6; margin: 9px 0; } .guide { color: #adc7c3; }
.examples { display: flex; flex-wrap: wrap; gap: 8px; } button { padding: 8px 12px; border-radius: 5px; border: 1px solid #719c97; background: #224442; color: inherit; cursor: pointer; }
@media (max-width: 600px) { .boss-release { margin: 10px; padding: 12px; } .examples { display: grid; } }
</style>
