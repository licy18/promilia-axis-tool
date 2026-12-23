<template>
  <Teleport to="body">
    <div class="cn-report-overlay cn-compact-workbench" :data-theme="theme" @click.self="emit('close')">
      <section class="cn-report" :data-theme="theme" role="dialog" aria-modal="true" aria-labelledby="cn-report-title" data-testid="cn-combat-report">
        <header class="cn-report-header">
          <div>
            <h2 id="cn-report-title">{{ recovered ? '实录' : reportVersion }}战斗报告</h2>
            <p v-if="recovered">{{ report.battle?.name || '实战还原轴' }} · 服务器回执</p>
            <p v-else>数据 {{ report.identity.dataBuild || '未标注' }} · 机制实现 {{ report.identity.mechanicsBuild || report.identity.build }}</p>
          </div>
          <button ref="closeButton" type="button" :aria-label="`关闭${recovered ? '实录' : reportVersion}报告`" @click="emit('close')">关闭</button>
        </header>
        <div v-if="!recovered" class="cn-report-crit-bar">
          <span class="cn-report-crit-label">暴击口径</span>
          <CnCritModeControl
            :model-value="effectiveCritMode"
            :seed="effectiveCritSeed"
            :locked="critLocked"
            :locked-reason="critLockedReason"
            compact
            data-testid="cn-report-crit-control"
            @update:model-value="emit('update:critMode', $event)"
            @update:seed="emit('update:critSeed', $event)"
          />
        </div>
        <p v-if="!recovered" class="notice">{{ recomputed ? `本结果已由当前核心根据${inputOrigin}重新计算，仍不代表完成角色验收。` : '仅查看导入的计算结果，不代表已重新计算或完成角色验收。' }}当前工作台项目不会被覆盖。</p>
        <p v-if="report.sourceContentReuse" data-testid="cn-report-source-reuse">当前数据清单 {{ report.identity.dataBuild }}，内容缓存 {{ report.sourceContentReuse.baselineDataBuild }}；四个核心容器逐字节一致，原始解析来源保留。</p>

        <CnReportSummary
          :report="report"
          :report-revision="reportRevision"
          :theme="theme"
          :fixed-boss-metrics="fixedBossMetrics"
          :kill-score="killScore"
          :fixed-dps-window="fixedDpsWindow"
          :window-ms="windowMs"
          :recovered="recovered"
          @update:window-ms="emit('update:windowMs', $event)"
          @show-lethal="showFirstLethal"
        />

        <div v-if="recovered">
          <button type="button" class="cn-raw-replay-button" data-testid="cn-report-open-raw-replay" @click="emit('open-replay-log')">
            查看原始战报
          </button>
        </div>
        <template v-else>
        <div class="cn-report-layer2" data-testid="cn-report-layer2">
          <div class="cn-report-donut-card">
            <CnDamageDonutPanel
              v-model:lens="lens"
              :report="report"
              :theme="theme"
              :actors="actors"
              size="report"
            />
          </div>
          <div class="cn-report-curves-col">
            <CnDamageCurve
              :report="report"
              :theme="theme"
              :crit-mode="effectiveCritMode"
              :playhead-ms="selected?.timeMs ?? null"
              @seek-ms="seekToMs"
            />
            <CnReportResourceCurves
              :resource-curves="report.resourceCurves ?? null"
              :theme="theme"
              :playhead-ms="selected?.timeMs ?? null"
              :actors="actors"
              @seek-ms="seekToMs"
            />
          </div>
        </div>

        <CnHitList
          :report="report"
          :report-revision="reportRevision"
          :selected-snapshot-index="cursor"
          :theme="theme"
          :actors="actors"
          @select-hit="cursor = $event"
          @open-graph="emit('open-graph', $event)"
        />

        <details class="cn-evidence-collapse" data-testid="cn-report-mechanism-evidence">
          <summary>机制与原生回执依据（36 节详情 · 默认折叠）</summary>
        <section v-if="fixedBossMetrics?.hpBars" data-testid="cn-report-hp-bars">
          <h3>Boss 血条</h3>
          <p>{{ fixedBossMetrics.hpBars.capacities.map(format).join(' / ') }} · 当前第 {{ fixedBossMetrics.hpBars.current.index + 1 }} 条，
            剩余 {{ format(fixedBossMetrics.hpBars.current.remainingHp) }}。按固定场景模板换条，关卡转阶段效果待实测回执。</p>
          <div v-if="fixedBossMetrics.hpBars.changes.length" class="report-table-scroll">
            <table><thead><tr><th>换条时刻（秒）</th><th>血条变化</th><th>本击扣血</th></tr></thead>
              <tbody><tr v-for="change in fixedBossMetrics.hpBars.changes" :key="change.runtimeSequenceIndex" data-testid="cn-report-hp-bar-change">
                <td>{{ format(change.timeMs / 1000) }}</td><td>{{ change.fromIndex + 1 }} → {{ change.toIndex + 1 }}</td><td>{{ format(change.hpDamage) }}</td>
              </tr></tbody>
            </table>
          </div>
        </section>
        <details v-if="report.controlBindings?.some(binding=>binding.controlId!==binding.legacySubSkillId)" data-testid="cn-report-control-bindings">
          <summary>动作控制来源</summary>
          <p>按客户端技能 ID 加载动作控制；等级表原始字段保留供核对，不用它替换当前动作。</p>
          <pre v-memo="[report]">{{ JSON.stringify(report.controlBindings,null,2) }}</pre>
        </details>
        <section v-if="report.spatialProjections?.length" class="notice" data-testid="cn-report-spatial-scope">
          <strong>空间条件仍未求解</strong>
          <p>本次默认命中参考中，已证明 {{ report.spatialProjections.length }} 处未求解分支不会改变本次观察窗口中已接入的伤害、削韧和回能事件；轨迹及销毁时点仍待接入。改变空间或命中设置后需重新验证。</p>
          <details><summary>空间分支与数值事件依据</summary><pre v-memo="[report]">{{ JSON.stringify(report.spatialProjections,null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.targetElements?.some(event=>event.kind==='target-displacement-fixed-reference')" class="notice" data-testid="cn-report-fixed-target-displacement">
          <p>当前按固定位置 Boss 计算：目标牵引等位移效果已记录，Boss 位置保持不变；真实推拉轨迹不在本次参考中执行。</p>
        </section>
        <section v-if="report.effects?.targetElements?.some(event=>event.kind==='target-presentation-source')" class="notice" data-testid="cn-report-target-presentation">
          <p>本次命中的震屏、闪白等表现来源已识别并单独记录；网页未播放这些效果，不额外产生伤害或属性变化。</p>
        </section>
        <section v-if="report.worldTimeScale" data-testid="cn-report-world-time-scale">
          <h3>演出与战斗计时</h3>
          <p>动作、弹体和召唤物按来源规定的对象倍率更新；公共元素、印记和击破计时分别处理，技能冷却继续计时。当前采用固定帧与实体顺序参考，实际客户端更新相位仍待实测。</p>
          <table><thead><tr><th>来源动作</th><th>作用对象</th><th>行为开始（秒）</th><th>行为结束（秒）</th></tr></thead><tbody>
            <tr v-for="(source,index) in report.worldTimeScale.sources" :key="index" :data-clock-action-id="source.actionId"><td>{{ report.planningAdapter?.actionPresentations?.[source.skillId]?.standardName??report.planningAdapter?.inputSkillNames?.[source.skillId]??`技能${source.skillId}` }}<small v-if="report.planningAdapter?.actionPresentations?.[source.skillId]?.standardName"> · {{ report.planningAdapter.inputSkillNames?.[source.skillId] }}</small></td><td>{{ worldClockTargets(source) }}</td><td>{{ format(source.startMs/1000) }}</td><td>{{ source.endMs==null?'观察中':format(source.endMs/1000) }}</td></tr>
          </tbody></table>
          <table><thead><tr><th>时间（秒）</th><th>公共元素计时倍率</th></tr></thead><tbody>
            <tr v-for="(change,index) in report.worldTimeScale.localScaleChanges" :key="index" :data-clock-time-ms="change.timeMs" :data-clock-scale="change.localScale"><td>{{ format(change.timeMs/1000) }}</td><td>{{ format(change.localScale) }}×</td></tr>
          </tbody></table>
          <details><summary>计时来源与已接入范围</summary><pre v-memo="[report]">{{ JSON.stringify(report.worldTimeScale,null,2) }}</pre></details>
        </section>
        <section v-if="report.bulletShooters?.some(shooter=>shooter.ring||shooter.delayedBornCount>0||shooter.bornCount>1)" class="notice" data-testid="cn-report-shooter-clock">
          <strong>延迟与批次发射</strong>
          <p>按来源条目逐发执行，动作结束后待发弹体继续计时。本次使用固定帧参考时钟，全局更新相位尚未实测确认。</p>
          <div v-if="report.bulletShooters.some(shooter=>shooter.ring)" data-testid="cn-report-ring-shooters">
            <p>环形发射的轮次和子弹生命周期已执行；点位采用声明的局部与随机参考，世界位置和实机随机状态尚未校准。</p>
            <div class="report-table-scroll"><table class="ring-shoot-table"><thead><tr><th>来源</th><th>已执行轮次</th><th>已生成弹体</th><th>状态</th></tr></thead><tbody>
              <tr v-for="shooter in report.bulletShooters.filter(row=>row.ring)" :key="shooter.id" :data-ring-emitter-id="shooter.id"><td>{{ propertyRecipient(shooter) }}</td><td>{{ shooter.ring.roundCount }}</td><td>{{ shooter.ring.actualBornCount }}</td><td>{{ shooter.cancelled?'已取消':shooter.complete?'已发完':'观察中' }}</td></tr>
            </tbody></table></div>
          </div>
          <details><summary>发射记录与时钟</summary><pre v-memo="[report]">{{ JSON.stringify({emissions:report.bulletEmissions,shooters:report.bulletShooters},null,2) }}</pre></details>
        </section>
        <section v-if="report.bulletPoses?.length" class="notice" data-testid="cn-report-source-poses">
          <p v-if="report.bulletPoses.some(pose=>pose.emitterOwner?.kind==='bullet')" data-testid="cn-report-parent-bullet-scope">分裂弹按父弹位姿与目标发射，后续移动切换沿来源执行。</p>
          <p>弹体按发射配置的偏移与方向推进。距离条件按来源读取锁点、出生时参考坐标或累计行程。已绑定的碰撞分支按对应几何和弹体时钟结算。</p>
          <p v-if="report.bulletPoses.some(pose=>pose.targetPoint)" data-testid="cn-report-target-point-scope">选敌使用角色前方 2 米的静止 Boss 参考点。已绑定的弹体锁点按来源读取。</p>
          <p v-if="report.bulletPoses.some(pose=>pose.creatorTarget)" data-testid="cn-report-creator-target-scope">回追创建者按当前运行时碰撞体中心更新；离场禁用碰撞体后按客户端空包围盒处理，弹体继续自身生命周期。角色姿态仍为静止单位参考，未做实机几何校准。</p>
          <details><summary>出生姿态、距离条件与停止</summary><pre v-memo="[report]">{{ JSON.stringify({poses:report.bulletPoses,moves:report.bulletMovementChanges??[],rotationResets:report.bulletRotationResets??[],conditions:report.bulletSpatialConditions,stops:report.bulletStops,queries:report.bulletTargetQueries,creatorTargets:report.bulletCreatorTargets??[]},null,2) }}</pre></details>
          <details v-if="sphereCollisionRows.length" data-testid="cn-report-pet-sphere-collision">
            <summary>弹体碰撞与行进距离</summary>
            <div class="report-table-scroll"><table><thead><tr><th scope="col">奇波</th><th scope="col">时间（秒）</th><th scope="col">行进距离（米）</th><th scope="col">碰撞半径（米）</th></tr></thead><tbody>
              <tr v-for="row in sphereCollisionRows" :key="row.id" :data-sphere-collision-instance-id="row.bulletInstanceId" :data-sphere-collision-time-ms="row.timeMs"
                  :data-sphere-collision-distance="row.distance">
                <td>{{ propertyRecipient({targetEntityId:row.nativePetInstanceId}) }}</td><td>{{ format(row.timeMs/1000) }}</td>
                <td>{{ format(row.distance) }}</td><td>{{ format(row.radius) }}</td>
              </tr>
            </tbody></table></div>
          </details>
          <details v-if="petReturnContacts.length" data-testid="cn-report-pet-return-contacts">
            <summary>弹体回程首次接触</summary>
            <div class="report-table-scroll"><table class="projectile-contact-table"><thead><tr><th scope="col">时间（秒）</th><th scope="col">奇波</th></tr></thead><tbody>
              <tr v-for="contact in petReturnContacts" :key="`${contact.bulletInstanceId}:${contact.timeMs}:${contact.branchIndex}:${contact.index}`"
                  :data-return-bullet-instance="contact.bulletInstanceId" :data-return-time-ms="contact.timeMs">
                <td>{{ format(contact.timeMs/1000) }}</td>
                <td>{{ contact.targetIds.map(targetEntityId=>propertyRecipient({targetEntityId})).join('、') }}</td>
              </tr>
            </tbody></table></div>
          </details>
          <details v-if="bulletRecipientFilters.length" data-testid="cn-report-bullet-recipient-filters">
            <summary>接收条件未满足的弹体效果</summary>
            <div class="report-table-scroll"><table class="projectile-contact-table"><thead><tr><th scope="col">时间（秒）</th><th scope="col">接触目标</th><th scope="col">效果</th></tr></thead><tbody>
              <tr v-for="event in bulletRecipientFilters" :key="`${event.eventId}:${event.elementId}:${event.targetEntityId}`"
                  :data-filtered-element-id="event.elementId" :data-filtered-target-kind="event.targetKind">
                <td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>元素 {{ event.elementId }}</td>
              </tr>
            </tbody></table></div>
          </details>
        </section>
        <section v-if="report.effects?.targetElements?.some(event=>event.kind!=='target-element-admission'||event.evaluation?.formulaId!==1)" class="notice" data-testid="cn-report-target-elements">
          <p>目标 Buff 与技能条件已按来源顺序记录。条件不满足的伤害不计入命中，也不作为打断；随机抽样和更新相位采用参考设置。</p>
          <section v-if="petFrozenRows.length" data-testid="cn-report-pet-frozen">
            <h3>奇波冻结</h3>
            <div class="report-table-scroll"><table><thead><tr><th scope="col">来源</th><th scope="col">开始（秒）</th><th scope="col">结束（秒）</th><th scope="col">解冻攻击</th></tr></thead><tbody>
              <tr v-for="{start,end,attacks} in petFrozenRows" :key="start.id" :data-frozen-start-ms="start.timeMs" :data-frozen-end-ms="end?.timeMs">
                <td>{{ propertyRecipient({targetEntityId:start.nativePetInstanceId}) }}</td>
                <td>{{ format(start.timeMs/1000) }}</td>
                <td>{{ end?format(end.timeMs/1000):'观察中' }}<small v-if="end?.reason==='cover-replaced'"> · 覆盖重施</small></td>
                <td>{{ attacks ? `${attacks} 次 · 0 伤害` : '—' }}</td>
              </tr>
            </tbody></table></div>
          </section>
          <section v-if="report.effects?.targetTimeHits?.length" data-testid="cn-report-target-time-hits">
            <h3>目标周期追击</h3><p>以下追击已计入总计；计时元素结束后保留已结算伤害。</p>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>来源</th><th>追击</th><th>技能等级</th><th>伤害</th><th>实际扣血</th><th>削韧</th><th>回能</th></tr></thead><tbody>
              <tr v-for="hit in report.effects?.targetTimeHits" :key="hit.hitKey" :data-target-time-element-id="hit.triggerElementId" :data-target-time-hit-key="hit.hitKey"><td>{{ format(hit.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:hit.actorId}) }}</td><td>{{ hit.effectName||'周期追击' }} · {{ hit.count }}/{{ hit.maximumCount }}</td><td>{{ hit.skillLevel }}</td><td>{{ format(hit.enemyHpDamage) }}</td><td>{{ format(hit.appliedHpDamage) }}</td><td>{{ format(hit.enemyToughnessDamage) }}</td><td>{{ format(hit.selfEnergyChange) }}</td></tr>
            </tbody></table></div>
            <p v-for="end in targetTimeEnds" :key="end.id" data-testid="cn-report-target-time-end">{{ format(end.timeMs/1000) }}秒 · {{ propertyRecipient({actorId:end.actorId}) }} · 计时元素已结束</p>
            <details><summary>周期追击与结束来源</summary><pre v-memo="[report]">{{ JSON.stringify({hits:report.effects?.targetTimeHits,ends:targetTimeEnds},null,2) }}</pre></details>
          </section>
          <details v-if="targetPropertyEvents.length" data-testid="cn-report-target-properties">
            <summary>目标属性变化 · {{ targetPropertyEvents.length }} 次施加／刷新<span v-if="targetPropertyRows.length>targetPropertyEvents.length"> · {{ targetPropertyRows.length-targetPropertyEvents.length }} 次结束</span></summary>
            <p v-if="targetPropertyEvents.some(event=>event.attributeId===4)">属性4保留为客户端来源记录；本次输出伤害仍按统一防御结算，不另设魔法防御乘区。</p>
            <div class="report-table-scroll"><table class="target-property-table"><thead><tr><th>时间（秒）</th><th>来源</th><th>变化</th></tr></thead><tbody>
              <tr v-for="event in targetPropertyRows" :key="event.id" :data-target-element-id="event.elementId" :data-target-property-operation="event.propertyRemoval?'remove':'apply'" :data-target-layer-count="event.propertyRemoval?0:event.after??1"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>
                <template v-if="event.propertyRemoval">{{ targetPropertyEndLabel(event) }}：{{ event.effectName || `属性${event.attributeId}` }}</template>
                <details v-else-if="event.properties?.length"><summary>{{ propertyChanges(event)[0]?.effectName }} 等{{ propertyChanges(event).length }}项</summary>
                  <ul><li v-for="property in propertyChanges(event)" :key="property.index">{{ property.effectName }}</li></ul>
                </details><template v-else>{{ event.effectName || `属性${event.attributeId}：${event.valueRaw}` }}</template>
                <span v-if="event.after>1"> × {{ event.after }} 层</span>
              </td></tr>
            </tbody></table></div>
          </details>
          <details><summary>目标效果与条件记录</summary><pre v-memo="[report]">{{ JSON.stringify({events:report.effects?.targetElements,rejectedDamageHits:report.rejectedDamageHits},null,2) }}</pre></details>
        </section>
        <section v-if="report.summonedItems?.length" class="notice" data-testid="cn-report-summoned-items">
          <p>召唤物按实例结算。自主伤害列在下方，带来源动作的伤害随该动作展示。召唤记录保留继承的技能等级和出生属性。</p>
          <div v-if="report.summonedItems.some(item=>item.releasedAtMs!=null)" class="report-table-scroll" data-testid="cn-report-item-release">
            <table><thead><tr><th>来源角色</th><th>开始死亡技（秒）</th><th>实际退场（秒）</th></tr></thead><tbody>
              <tr v-for="item in report.summonedItems.filter(item=>item.releasedAtMs!=null)" :key="item.instanceId" :data-item-instance-id="item.instanceId"><td>{{ propertyRecipient({actorId:item.actorId}) }}</td><td>{{ format(item.destroyedAtMs/1000) }}</td><td>{{ format(item.releasedAtMs/1000) }}</td></tr>
            </tbody></table>
          </div>
          <p v-if="report.summonedItems.some(item=>item.lifecyclePending)" data-testid="cn-report-summon-switch-pending">切人后召唤物的存续尚待确认：本次在首次切人时截断观察，不将截断时点视作实际消失时点。</p>
          <p v-if="report.summonedItems.some(item=>item.destructionReason==='observed-owner-switch'&&item.lifecycleEvidence?.kind==='user-playtest-observation')" data-testid="cn-report-summon-switch-observed">小精灵按三测实机观察在切人时立即消失，施法与位移在切人时结束。</p>
          <details><summary>召唤记录</summary><pre v-memo="[report]">{{ JSON.stringify(report.summonedItems,null,2) }}</pre></details>
        </section>
        <section v-if="report.summonedItemSettlements?.length" data-testid="cn-report-summoned-settlements">
          <h3>召唤物自主结算</h3>
          <p>以下结算已计入总计，不额外占用前台动作。窄屏可横向滚动查看完整明细。</p>
          <div class="report-table-scroll" data-testid="cn-report-summoned-settlement-scroll" tabindex="0" aria-label="召唤物自主结算明细"><table><thead><tr><th>召唤者</th><th>召唤物</th><th>结算次数</th><th>伤害</th><th>削韧</th><th>回能</th><th>首末结算（秒）</th></tr></thead><tbody>
            <tr v-for="item in report.summonedItemSettlements" :key="item.instanceId" :data-item-instance-id="item.instanceId">
              <td>{{ propertyRecipient({actorId:item.actorId,targetEntityId:item.sourceEntityId}) }}</td><td>{{ item.nativeAgent==='ElfItem'?'小精灵':'召唤物' }}</td>
              <td>{{ item.hitCount }}</td><td>{{ format(item.totals.enemyHpDamage) }}</td><td>{{ format(item.totals.enemyToughnessDamage) }}</td><td>{{ format(item.totals.selfEnergyChange) }}</td>
              <td>{{ format(item.firstTimeMs/1000) }} — {{ format(item.lastTimeMs/1000) }}</td>
            </tr>
          </tbody></table></div>
        </section>
        <section v-if="report.summonedEnemies?.length" class="notice" data-testid="cn-report-summoned-enemies">
          <p v-if="report.summonedEnemies.every(entity=>entity.referenceDamageIntegrated)">当前观察窗内的召唤伤害已接入最终扣血。召唤单位使用独立实例和创建时继承属性，后续收到的友方属性效果按生效时点结算。创建角色与当前前台保持区分；观察终点之后的攻击未计入。</p>
          <p v-else>召唤单位按独立实例记录，创建角色与当前前台保持区分。部分召唤效果或属性仍待接入，相关待确认项未计入完整伤害。</p>
          <details><summary>召唤实例与待接效果</summary><pre v-memo="[report]">{{ JSON.stringify(report.summonedEnemies,null,2) }}</pre></details>
        </section>
        <details v-if="report.summonedItems?.some(item=>item.motionReference)" data-testid="cn-report-summoned-motion">
          <summary>召唤物位移与朝向</summary>
          <p>物件按继承的锁目标与技能曲线移动；位置采用平地、无障碍的参考，命中仍按默认设置。未代入真实地形、Boss被击骨骼和碰撞体，朝向未用于本次默认命中判断。</p>
          <p v-if="report.summonedItems.some(item=>item.motionReference?.cameraRotationReference==='identity-unobserved-reference')">小精灵的跟随点采用初始相机朝向参考，尚未代入实机镜头朝向。</p>
          <table><thead><tr><th>来源角色</th><th>已开始的位移段</th><th>出生位置（米）</th><th>观察末位置（米）</th></tr></thead><tbody>
            <tr v-for="item in report.summonedItems.filter(item=>item.motionReference)" :key="item.instanceId">
              <td>{{ propertyRecipient({targetEntityId:item.actorId,actorId:item.actorId}) }}</td>
              <td>{{ item.motionJournal.filter(event=>event.kind==='summoned-motion-start').length }}</td>
              <td>{{ ['x','y','z'].map(axis=>format(item.motionReference.position[axis])).join(', ') }}</td>
              <td>{{ ['x','y','z'].map(axis=>format(item.finalPose.position[axis])).join(', ') }}</td>
            </tr>
          </tbody></table>
        </details>
        <section v-if="report.effects?.summonTriggers?.length" class="notice" data-testid="cn-report-summon-triggers">
          <p>召唤物满足伤害条件后触发 {{ summonTriggerCount }} 次，发出 {{ (report.effects?.summonTriggers?.length??0) }} 条效果施加请求；同一实例按技能规定的次数触发。</p>
          <details><summary>伤后触发与施加对象</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.summonTriggers,null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.ownSpRecovery?.length" class="notice" data-testid="cn-report-own-sp">
          <details><summary>技能额外回能条件</summary>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>回能角色</th><th>效果</th><th>条件</th><th>实际回能</th></tr></thead><tbody>
              <tr v-for="event in report.effects?.ownSpRecovery" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.effectName }}<small v-if="event.timeTrigger"> · {{ propertyRecipient({actorId:event.sourceActorId}) }} · 第{{ event.timeTrigger.count }}次</small><small v-if="event.teamSharingReference"> · {{ propertyRecipient({actorId:event.sourceActorId}) }}共享</small></td><td>{{ !event.admitted?'未满足':event.reason==='native-sp-locked'?'能量获取锁定':'满足' }}</td><td>{{ format(event.delta) }}</td></tr>
            </tbody></table></div>
          </details>
          <details><summary>回能来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.ownSpRecovery,null,2) }}</pre></details>
        </section>
        <details v-if="report.effects?.cooldownModifications?.length" data-testid="cn-report-cooldown-modifications"><summary>技能冷却调整</summary>
          <p>记录已触发的调整请求；实际应用取决于技能是否拥有及当时的冷却状态，释放资格由核心核对。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>施加者</th><th>对象</th><th>技能范围</th><th>冷却请求</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.cooldownModifications" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.sourceActorId??event.actorId}) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ event.slot<0?'冷却中的技能':event.slot===3?'星鸣技':`技能槽${event.slot}` }}</td><td>{{ event.setCurrent?(event.useBasePeriod?'设置原始冷却':`设置剩余${format(event.value)}秒`):format(event.value) }}</td></tr>
          </tbody></table></div><details><summary>冷却变化来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.cooldownModifications,null,2) }}</pre></details>
        </details>
        <section v-if="report.recoveryItems?.length" class="notice" data-testid="cn-report-recovery-balls">
          <p>恢复球生成 {{ report.recoveryItems.filter(item=>item.createdCount===1).length }} 个，拾取 {{ report.recoveryItems.filter(item=>item.pickupAtMs!==null&&item.pickupAtMs!=null).length }} 个，上限限制 {{ report.recoveryItems.filter(item=>item.status==='native-new-count-clamped').length }} 次。</p>
          <p>接触采用源表站立胶囊、平地和 Boss 面向角色的参考；随机流固定用于复算，尚未实测运行时身形与更新相位。仅计算当前观察角色的拾取与注入。</p>
          <details><summary>恢复球、拾取与容量记录</summary><pre v-memo="[report]">{{ JSON.stringify({items:report.recoveryItems,pickups:report.recoveryPickups},null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.actorHealing?.length" class="notice" data-testid="cn-report-actor-healing">
          <h3>治疗与过量治疗</h3>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>施疗者</th><th>受治疗者</th><th>生成治疗</th><th>实际回血</th><th>过量治疗</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.actorHealing" :key="event.hitKey" :data-heal-element-id="event.elementId" :data-time-trigger-id="event.timeTrigger?.elementId"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.nativePetHealingInstanceId??event.sourceActorId??event.actorId}) }}<small v-if="event.timeTrigger"> · 周期回血 · 第{{ event.timeTrigger.count }}次</small><small v-if="event.nativeDefeat"> · {{ event.effectName || '击杀恢复' }}</small></td><td>{{ propertyRecipient(event) }}</td><td>{{ format(event.generated) }}</td><td>{{ format(event.appliedHealing) }}</td><td>{{ format(event.overHeal) }}</td></tr>
          </tbody></table></div>
          <details><summary>生命与治疗来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.actorHealing,null,2) }}</pre></details>
          <details v-if="actorHpChecks.length" data-testid="cn-report-actor-hp-conditions"><summary>血量条件与周期移除记录</summary>
            <p>血量条件按实际结算值检查；受击后监听只随原生受击事件触发，回血或单独血量变化不会冒充受击。护盾完全挡伤时仍按原生事件回执判断。</p><pre v-memo="[report]">{{ JSON.stringify(actorHpChecks,null,2) }}</pre></details>
        </section>
        <section v-if="inheritedEffects.length" class="notice" data-testid="cn-report-inherited-effects">
          <h3>随切人继承的效果</h3>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>效果</th><th>从</th><th>到</th><th>添加者</th><th>到期（秒）</th></tr></thead><tbody>
            <tr v-for="event in inheritedEffects" :key="event.id" :data-inherited-element-id="event.elementId" :data-inherit-type="event.inheritType">
              <td>{{ format(event.timeMs/1000) }}</td><td>{{ event.effectName ?? `元素 ${event.elementId}` }}</td><td>{{ propertyRecipient({actorId:event.fromActorId}) }}</td><td>{{ propertyRecipient({actorId:event.targetEntityId}) }}</td>
              <td>{{ event.inheritType===1?'接手角色':'原添加者' }} · {{ propertyRecipient({actorId:event.attackerEntityId??event.actorId}) }}</td><td>{{ Number.isFinite(event.expiresAtMs)?format(event.expiresAtMs/1000):'持续' }}</td>
            </tr>
          </tbody></table></div>
        </section>
        <section v-if="report.pendingDamageActions?.length" class="notice" data-testid="cn-report-pending-damage">
          <p v-if="report.pendingDamageActions.some(event=>['summoned-combat-unimplemented','summoned-behavior-combat-unimplemented'].includes(event.reason))">召唤战斗待接入：相关动作只结算已接入的事件，完整伤害尚未确认。</p>
          <p v-if="report.pendingDamageActions.some(event=>event.reason==='bullet-emission-unimplemented')">弹体发射待接入：相关动作的完整伤害尚未确认。</p>
          <p v-if="report.pendingDamageActions.some(event=>event.reason==='bullet-firing-observation-incomplete')">观察窗口内尚未发完弹体，相关动作的完整伤害尚未确认。</p>
          <p v-if="report.pendingDamageActions.some(event=>event.reason==='summoned-item-observation-incomplete')">观察窗口内召唤物尚未完成技能，相关动作的完整伤害尚未确认。</p>
        </section>
        <template v-if="report.planningAdapter">
          <p>{{ report.planningAdapter.scope }}<template v-if="Number.isFinite(report.planningAdapter.editingDurationMs)">；编辑宽度 {{ report.planningAdapter.editingDurationMs }}ms</template><template v-if="Number.isFinite(report.planningAdapter.referenceExecutionWindowMs ?? report.observationEndMs)">；参考执行窗口 {{ report.planningAdapter.referenceExecutionWindowMs ?? report.observationEndMs }}ms</template>。</p>
          <p v-if="report.planningAdapter.actions?.length>1" data-testid="cn-report-planning-sequence">共 {{ report.planningAdapter.actions.length }} 条动作，状态连续结算；冷却按各技能来源检查。</p>
          <p v-if="report.planningAdapter.initialEntry" data-testid="cn-report-initial-entry">{{ report.planningAdapter.initialEntry.scope }}。来源入场槽 {{ report.planningAdapter.initialEntry.sourceSlot }}；{{ report.planningAdapter.initialEntry.validatedPlayerStateReference?'本次已按声明玩家状态检查切人资格':'本次显式假定初始入场前置满足' }}，后续动作按实际窗口或自然停止后的待机释放结算。</p>
        </template>
        <p v-if="report.scope" class="notice">{{ report.scope }}</p>
        <section v-if="report.nativePets?.instances?.length" data-testid="cn-report-pets">
          <h3>出战奇波</h3>
          <p>{{ report.nativePets.scope }}。</p>
          <div v-for="pet in report.nativePets.instances" :key="pet.instanceId" :data-pet-instance-id="pet.instanceId">
            <p>{{ propertyRecipient({actorId:pet.ownerActorId}) }} · {{ pet.name }} · {{ pet.petLevel }}级 · 剩余能量 {{ format(pet.remainingSp) }}/{{ format(pet.maxSp) }}</p>
            <p v-if="report.nativePets.unboundContacts?.some(row=>row.nativePetInstanceId===pet.instanceId)" class="notice" data-testid="cn-report-pet-contact-pending">
              部分弹体的接收者待确认，本次战报统计已结算效果。
            </p>
            <p v-if="report.nativePets.unboundDirectContacts?.some(row=>row.nativePetInstanceId===pet.instanceId)"
               class="notice" data-testid="cn-report-pet-direct-contact-pending">
              部分在场接收者缺少碰撞体参考，友方技能显示已确认的结算。
            </p>
            <details v-if="petContactsByInstance.has(pet.instanceId)" data-testid="cn-report-pet-friendly-contact">
              <summary>友方效果接收</summary>
              <table><thead><tr><th scope="col">时间</th><th scope="col">接收者</th><th scope="col">来源</th></tr></thead><tbody>
                <tr v-for="contact in petContactsByInstance.get(pet.instanceId)" :key="contact.id" :data-pet-contact-target="contact.targetId">
                  <td>{{ format(contact.timeMs/1000) }} 秒</td><td>{{ propertyRecipient({targetEntityId:contact.targetId}) }}</td>
                  <td>{{ contact.bulletId==null?'技能范围':`弹体 ${contact.bulletId}` }}</td>
                </tr>
              </tbody></table>
            </details>
            <details v-if="report.nativePets.terrainDeployments?.some(row=>row.nativePetInstanceId===pet.instanceId)" data-testid="cn-report-pet-terrain">
              <summary>触地派生</summary>
              <div class="report-table-scroll"><table><thead><tr><th scope="col">触地（秒）</th><th scope="col">派生弹体</th><th scope="col">友方接触</th><th scope="col">状态</th></tr></thead><tbody>
                <tr v-for="row in report.nativePets.terrainDeployments.filter(row=>row.nativePetInstanceId===pet.instanceId)"
                    :key="row.bulletInstanceId" :data-pet-terrain-bullet="row.bulletId">
                  <td>{{ format(row.timeMs/1000) }}</td>
                  <td>{{ row.children.length }}</td>
                  <td>{{ row.receivers.length?row.receivers.map(targetEntityId=>propertyRecipient({targetEntityId})).join('、'):'无' }}</td>
                  <td>{{ row.resolved?'已结束':'观察窗内待结算' }}</td>
                </tr>
              </tbody></table></div>
            </details>
            <details v-if="petFormChangesByInstance.has(pet.instanceId)" data-testid="cn-report-pet-form-changes">
              <summary>形态切换</summary>
              <div class="report-table-scroll"><table><thead><tr><th scope="col">时间（秒）</th><th scope="col">形态</th></tr></thead><tbody>
                <tr v-for="(change,index) in petFormChangesByInstance.get(pet.instanceId)"
                    :key="index" :data-pet-form-selection="change.requestedSkillIndex" :data-time-ms="change.timeMs">
                  <td>{{ format(change.timeMs/1000) }}</td>
                  <td>形态 {{ change.requestedSkillIndex+1 }}</td>
                </tr>
              </tbody></table></div>
            </details>
            <div class="report-table-scroll"><table><thead><tr><th>动作</th><th>开始（秒）</th><th>停止（秒）</th><th>能量</th></tr></thead><tbody>
              <tr v-for="entry in report.nativePets.receipts.filter(row=>row.nativePetInstanceId===pet.instanceId&&row.kind==='native-pet-skill-start')"
                :key="entry.nativePetCastId" :data-pet-slot="entry.slot" :data-time-ms="entry.timeMs" :data-pet-form-index="entry.formIndex??0">
                <td>{{ entry.nativePetSkillTrigger?'奇波派生技':entry.slot===CN_PET_JOINT_STRIKE_SLOT?'星结合击':entry.nativePetAi?'奇波普攻':entry.nativePetResponseId?'自动跟招':entry.slot===205?'闪现准备':'奇波特技' }}<small v-if="entry.formIndex>0"> · 形态 {{ entry.formIndex+1 }}</small></td>
                <td>{{ format(entry.timeMs/1000) }}</td>
                <td>{{ report.nativePets.stops.find(stop=>stop.nativePetCastId===entry.nativePetCastId)?.timeMs!=null?
                  format(report.nativePets.stops.find(stop=>stop.nativePetCastId===entry.nativePetCastId).timeMs/1000):'观察窗内未停止' }}</td>
                <td>{{ entry.energyBefore }} → {{ entry.energyAfter }}</td>
              </tr>
            </tbody></table></div>
            <ul v-if="report.nativePets.banishEvents?.some(event=>event.nativePetInstanceId===pet.instanceId)" data-testid="cn-report-pet-banish">
              <li v-for="event in report.nativePets.banishEvents.filter(row=>row.nativePetInstanceId===pet.instanceId)" :key="event.id"
                  :data-pet-selectable="event.canBeSelected" :data-time-ms="event.timeMs">
                {{ format(event.timeMs/1000) }} 秒 · {{ event.canBeSelected ? '恢复选中和碰撞' : '暂时无法被选中或碰撞' }}
              </li>
            </ul>
            <details v-if="report.nativePets.hitRecovery?.some(row=>row.nativePetInstanceId===pet.instanceId)" data-testid="cn-report-pet-hit-recovery">
              <summary>命中回能</summary>
              <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>来源</th><th>入账</th><th>能量</th></tr></thead><tbody>
                <tr v-for="row in report.nativePets.hitRecovery.filter(row=>row.nativePetInstanceId===pet.instanceId)"
                  :key="row.hitKey" :data-pet-energy-hit="row.hitKey">
                  <td>{{ format(row.timeMs/1000) }}</td>
                  <td>{{ propertyRecipient({actorId:row.sourceActorId}) }} · {{ row.shared?'队友共享':'搭档命中' }}</td>
                  <td>{{ format(row.applied) }}</td>
                  <td>{{ format(row.before) }} → {{ format(row.after) }}</td>
                </tr>
              </tbody></table></div>
            </details>
            <ul v-if="report.nativePets.fieldEvents?.some(event=>event.nativePetInstanceId===pet.instanceId)">
              <template v-for="event in report.nativePets.fieldEvents.filter(row=>row.nativePetInstanceId===pet.instanceId)" :key="event.id">
                <li v-if="['native-pet-switch-ignored-during-ultimate','native-pet-exit-start','native-pet-exit-finish','native-pet-enter-finish'].includes(event.kind)"
                  :data-pet-field-kind="event.kind" :data-time-ms="event.timeMs">
                  {{ format(event.timeMs/1000) }} 秒 · {{ ({
                    'native-pet-switch-ignored-during-ultimate':'切人后继续施放特技','native-pet-exit-start':'开始退场',
                    'native-pet-exit-finish':'退场消隐（未触发战场离开清除）','native-pet-enter-finish':'入场完成'
                  })[event.kind] }}
                </li>
              </template>
            </ul>
          </div>
          <details><summary>奇波来源和命中</summary><pre v-memo="[report]">{{ JSON.stringify(report.nativePets,null,2) }}</pre></details>
        </section>
        <section v-if="report.playerReceiveListeners?.length" class="notice" data-testid="cn-report-player-receive-listeners">
          <h3>独立Player受击监听</h3>
          <p>监听已注册到独立Player，不是前台英雄。当前固定Boss不攻击，受击条件未求值；不使用英雄血量代替Player状态。</p>
          <div class="report-table-scroll"><table><thead><tr><th>注册时间（秒）</th><th>来源角色</th><th>接收者</th><th>事件</th><th>执行状态</th></tr></thead><tbody>
            <tr v-for="entry in report.playerReceiveListeners" :key="entry.id" :data-player-listener-id="entry.id" :data-player-id="entry.playerId" :data-time-ms="entry.timeMs">
              <td>{{ format(entry.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:entry.actorId}) }}</td><td>独立Player</td><td>受击后</td><td>已注册 · 当前场景暂缓执行</td>
            </tr>
          </tbody></table></div><details><summary>Player注册与生命周期来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.playerReceiveListeners,null,2) }}</pre></details>
        </section>
        <section v-if="report.passiveStartup?.length" data-testid="cn-report-passive-startup">
          <h3>开场第一被动</h3>
          <p>按已声明的主控存活状态和原生生效条件预载；未接线的第二被动没有启动。实际宿主开场调度仍待对照。</p>
          <table><thead><tr><th>角色</th><th>被动</th><th>结果</th></tr></thead><tbody>
            <tr v-for="entry in report.passiveStartup" :key="`${entry.actorId}:${entry.timeMs}`"><td>{{ entry.characterName }}</td><td>第一被动</td><td>{{ entry.pendingCount?'部分预载':entry.admitted?'已预载':'未启动' }}</td></tr>
          </tbody></table>
          <details><summary>开场来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.passiveStartup,null,2) }}</pre></details>
        </section>
        <details v-if="report.cultivationAttributes?.length"><summary>培养与装配属性来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.cultivationAttributes,null,2) }}</pre></details>
        <section v-for="actor in report.cultivationAttributes?.filter(a=>a.loadout)??[]" :key="actor.actorId" data-testid="cn-report-loadout" :data-actor-id="actor.actorId">
          <h3>{{ propertyRecipient({actorId:actor.actorId}) }} · 本次装配</h3>
          <p v-if="actor.loadout.soulessence">灵子：{{ actor.loadout.soulessence.item.displayName }} · {{ actor.loadout.soulessence.selection.level }}级 · 突破阶段{{ actor.loadout.soulessence.selection.rank }} · {{ actor.loadout.soulessence.selection.grade+1 }}张</p>
          <p v-if="actor.loadout.localCooldownReference" data-testid="cn-report-loadout-cooldown-reference">此场景假定无服务端冷却回写。装备静态冷却词条计入面板，施放间隔由本地基础冷却和动态修正决定。</p>
          <p v-for="effect in actor.loadout.resolvedEffects?.filter(e=>e.scopeNotice)??[]" :key="`${effect.skillId}:${effect.level}`" data-testid="cn-report-loadout-scope">{{ effect.displayName }}：{{ effect.scopeNotice }}。</p>
          <table><thead><tr><th>装备</th><th>强化</th><th>品质倍率</th><th>品阶</th></tr></thead><tbody>
            <tr v-for="item in actor.loadout.equipment.items" :key="item.item.id"><td>{{ item.item.displayName }}</td><td>+{{ item.selection.level }}</td><td>{{ Number(item.factor.toFixed(4)) }}</td><td>{{ item.selection.grade }}</td></tr>
          </tbody></table>
          <p>来源属性已进入主动作与独立尾击；普通暴击按各角色配置执行。</p>
        </section>
        <section v-if="hasLoadoutEvidence" data-testid="cn-report-loadout-effects">
          <h3>灵子与装备触发</h3>
          <p data-testid="cn-report-loadout-trigger-count">来源条件触发 {{ loadoutConditionTriggerCount }} 次。初始效果按当前来源声明预载，尚未对照服务器回执；伤害前效果参与当次计算，伤后新Buff不回算已生成的伤害。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(isSourceClearedPreload)" data-testid="cn-report-loadout-source-clear-reference">这类常驻效果按客户端来源参考：角色完成退场后清除，普通切回不自动恢复；该行为尚未实机互证。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeSourceClearFlags===74&&e.sourceIdentity.nativeLoadoutPolicy==='source-before-skill-self-property-reference')" data-testid="cn-report-loadout-before-skill-exit-reference">增益在符合条件的技能开始时生效，角色实际完成退场时移除。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>isSourceClearedPreload(e)&&e.modifiers?.some(m=>m.attributeId===231))" data-testid="cn-report-loadout-mastery-sample-reference">超限会心率已进入实际概率输入；当前超限参考固定取样为1（不触发会心），未还原客户端随机流。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-self-owned-buff-before-skill-reference'&&e.sourceIdentity.nativeSourceClearFlags!==0)" data-testid="cn-report-loadout-owned-buff-reference">星携技实际释放后生效；切人未触发星携技时不会刷新。Buff结束或来源角色完成退场后，子效果同步清除。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-self-owned-buff-before-skill-reference'&&e.sourceIdentity.nativeSourceClearFlags===0)">符合条件的动作开始时叠加短时增益，Buff 到期后对应的增伤同时清除。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-self-owned-buff-after-damage-reference')" data-testid="cn-report-loadout-after-damage-buff-reference">光属性伤害结算后生效，仅提高后续地属性伤害；再次触发刷新持续时间，切人保留至Buff结束。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-before-skill-party-effects-reference')" data-testid="cn-report-loadout-party-effects-reference">实际技能开始且满足触发条件时，向全队施加对应效果；未释放技能时不刷新。<span v-if="report.effects?.actorHealing?.some(e=>e.nativeBeforeSkillEffectsEventId)">治疗按每位受疗者的生命上限计算；满血时实际治疗为0，仍保留治疗触发记录。</span></p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-after-skill-party-effects-reference')" data-testid="cn-report-loadout-after-skill-party-effects-reference">技能实际停止时触发，全队获得治疗和增益。
            <span v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900340)">唤灵按携带者的生命上限治疗，并提升全队攻击力。</span>
            <span v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900350)">药草大丰收按每位受疗者的生命上限治疗，并提升全队暴击伤害；当前效果配置没有额外回能。</span>
            当前客户端正文与效果配置存在差异，本报告按效果配置结算。满血时实际治疗为0，仍保留治疗触发记录。
          </p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.nativeLoadoutPolicy==='source-before-damage-party-property-reference'||e.sourceIdentity?.calculationPhase==='before-output'&&e.sourceIdentity.nativeDamageEffectTargetType===15&&e.modifiers?.some(m=>m.attributeId===229))" data-testid="cn-report-loadout-before-damage-party-reference">符合条件的伤害计算前提高全队调谐强度，作用于后续超限伤害；再次触发刷新持续时间，切人后保留至效果结束。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900890)" data-testid="cn-report-loadout-fivegrain-reference">五谷丰登为携带者提供常驻光伤增益，切人后保留，仅影响匹配的光属性输出。当前数值按原生档位配置结算，保留与正文的差异。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900900)" data-testid="cn-report-loadout-evening-reference">宵祝在星鸣技实际停止后提高携带者的普攻伤害，持续24秒，重复触发刷新。重击、星决技及到期后的普攻不受这条增益影响。当前数值按原生档位配置结算，保留与正文的差异。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900930)" data-testid="cn-report-loadout-ancient-key-reference">远古秘钥在星决技实际停止时给全队提供20秒调谐增益；切人提前结束也按真实停止时点判定，同名增益覆盖为1层。当前数值按原生档位配置结算，保留与正文的差异。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900220)" data-testid="cn-report-loadout-flight-reference">失控飞行在携带者前台获得火印记时，提高全队调谐强度，持续24秒；后台收到共享印记不触发，重复触发刷新。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900240)" data-testid="cn-report-loadout-moon-reference">月下秘仪有两条增益：普攻实际结束后叠加暴击伤害，持续5秒、最多5层；携带者前台时消耗火印记，提高自身暴击率，持续15秒并覆盖刷新。这两条增益不局限于普攻伤害，当前按原生配置结算，保留与文字描述的差异。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1900250)" data-testid="cn-report-loadout-mischief-reference">恶作剧前奏在普攻实际结束后叠加火伤增益，持续5秒、最多5层，重复触发刷新。当前按原生技能图和灵子档位结算，保留与文字描述的差异。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1901110)" data-testid="cn-report-loadout-consume-threshold-reference">迫不及待在携带者前台时累计实际消耗的任意印记。达到2枚时提高携带者的超限强度，持续15秒；重复触发刷新，多余计数留到下一次消耗。</p>
          <p v-if="(report.effects?.loadoutLifecycle??[]).some(e=>e.sourceIdentity?.skillEntryId===1901160)" data-testid="cn-report-loadout-consume-party-reference">美味稍等片刻在携带者前台时，由实际印记消耗触发。全队存活角色（含后台）获得攻击力增益，持续24秒，重复触发刷新。</p>
          <p v-for="effect in report.activeLoadoutEffects" :key="`${effect.effectId}:${effect.targetId}`">{{ loadoutEffectLabel(effect) }} → {{ propertyRecipient({actorId:effect.targetId,targetKind:effect.targetKind}) }}：<template v-if="isLoadoutRecorder(effect)">印记消耗记录常驻；属性增益按下表各自到期。</template><template v-else>{{ effect.stacks }}层；{{ effect.permanent ? '来源常驻效果' : effect.expiresAtMs==null?'观察结束时仍持续，本次窗口尚未覆盖结束时点':`观察结束时仍持续，计划于 ${format(effect.expiresAtMs/1000)} 秒结束` }}。</template></p>
          <div class="report-table-scroll"><table class="loadout-lifecycle-table"><thead><tr><th>时间（秒）</th><th>效果</th><th>来源角色</th><th>作用目标</th><th>状态</th><th>层数</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.loadoutLifecycle" :key="event.eventId" :data-loadout-event="event.eventId" :data-loadout-entry-id="event.sourceIdentity?.skillEntryId" :data-loadout-element-id="event.sourceIdentity?.elementConfigId" :data-source-actor-id="event.actorId" :data-target-actor-id="event.targetId"><td>{{ format(event.timeMs/1000) }}</td><td>{{ loadoutEffectLabel(event) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ propertyRecipient({actorId:event.targetId,targetKind:event.targetKind}) }}</td><td>{{ isLoadoutRecorder(event)&&event.type==='EFFECT_APPLIED'?'开始记录':loadoutEventLabels[event.type]??event.type }}</td><td>{{ event.stackBefore }} → {{ event.stackAfter }}</td></tr>
          </tbody></table></div>
          <details v-if="loadoutElementChecks.length" data-testid="cn-report-loadout-element-events"><summary>装配的印记获取触发</summary>
            <p v-if="dreamBackgroundReference" data-testid="cn-report-dream-field-reference">一梦千约的文案包含在场条件，当前本地注册与复制链未见对应判断；后台触发仅作客户端来源参考，尚未实机互证。</p>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>穿戴者</th><th>印记来源</th><th>穿戴者状态</th><th>获得印记</th><th>判定</th></tr></thead><tbody>
              <tr v-for="check in loadoutElementChecks" :key="check.id" :data-element-get-passed="check.passed"><td>{{ format(check.timeMs/1000) }}</td><td>{{ propertyRecipient(check) }}<small> · {{ check.sourceName }}</small></td><td>{{ propertyRecipient({actorId:check.sourceActorId}) }}</td><td>{{ check.holderOnField===true?'前台':check.holderOnField===false?'后台':'参考未给定' }}</td><td>{{ check.mark }}印记</td><td>{{ check.passed?'满足':'未满足' }}</td></tr>
            </tbody></table></div>
          </details>
          <details v-if="loadoutTargetChecks.length" data-testid="cn-report-loadout-target-conditions"><summary>装配的目标效果条件</summary>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>来源角色</th><th>来源效果</th><th>目标效果</th><th>持有层数</th><th>结果</th></tr></thead><tbody>
              <tr v-for="check in loadoutTargetChecks" :key="check.id" :data-target-condition-passed="check.passed"><td>{{ format(check.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:check.actorId}) }}</td><td>{{ check.sourceName }}</td><td>{{ check.name }}</td><td>{{ check.count }}</td><td>{{ check.passed ? '满足' : '未满足' }}</td></tr>
            </tbody></table></div>
          </details>
          <details v-if="loadoutOwnerChecks.length" data-testid="cn-report-loadout-owner-conditions"><summary>{{ loadoutOwnerPropertyChecks?'装配的持有条件':'装配的共享印记条件' }}</summary>
            <p v-if="loadoutOwnerChecks.some(e=>e.eventType===6&&e.attributeId==null)">按技能实际结束时的共享库存判断；印记后续变化不回算已触发的效果。印记条件和技能条件均满足才触发。</p>
            <p v-if="loadoutOwnerChecks.some(e=>e.eventType===6&&e.attributeId!=null)">按技能实际结束时穿戴者持有的增益判断，之后的获得或到期不回算本次触发。</p>
            <p v-if="loadoutOwnerChecks.some(e=>e.eventType===5)">按技能实际开始时穿戴者持有的效果判断，之后的获得或到期不回算本次触发。</p>
            <p v-if="loadoutOwnerChecks.some(e=>e.eventType===1)" data-testid="cn-report-loadout-before-damage-reference">按伤害计算前的共享库存判断；各条条件分别检查，重复满足仍遵从效果的叠层上限。</p>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>穿戴者</th><th>来源效果</th><th>{{ loadoutOwnerChecks.some(e=>e.eventType!==6)?'触发动作':'结束动作' }}</th><th>{{ loadoutOwnerPropertyChecks?'持有效果':'共享印记' }}</th><th>层数</th><th>{{ loadoutOwnerPropertyChecks?'持有条件':'印记条件' }}</th><th>本次触发</th></tr></thead><tbody>
              <tr v-for="check in loadoutOwnerChecks" :key="check.id" :data-owner-condition-passed="String(check.triggerPassed)" :data-owner-event-type="check.eventType"><td>{{ format(check.timeMs/1000) }}</td><td>{{ propertyRecipient(check) }}</td><td>{{ check.sourceName }}</td><td>{{ layerControlActionName(check) }}<small v-if="check.eventType===1"> · 伤害计算前</small><small v-else-if="check.eventType===5"> · 技能开始</small></td><td>{{ check.heldName }}</td><td>{{ check.count }}</td><td>{{ check.passed?'满足':'未满足' }}</td><td>{{ check.triggerPassed?'满足':'未满足' }}</td></tr>
            </tbody></table></div>
          </details>
          <details v-if="loadoutStopEvents.length" data-testid="cn-report-loadout-skill-stops"><summary>装配的技能结束触发</summary>
            <p>按主技能实际停止时点判定，提前取消也会检查条件；独立尾击仍可继续出伤。</p>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>穿戴者</th><th>结束动作</th><th>结束方式</th><th>结果</th></tr></thead><tbody>
              <tr v-for="(event,index) in loadoutStopEvents" :key="index" :data-skill-stop-passed="String(event.passed)"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ layerControlActionName(event) }}</td><td>{{ lifeEndLabel(report.mainSkillLifecycles?.find(life=>life.actionId===event.actionId)??{actionId:event.actionId,termination:event.skillTermination}) }}</td><td>{{ event.passed?'满足':'未满足' }}</td></tr>
            </tbody></table></div>
          </details>
          <details><summary>装配触发来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.equipment,null,2) }}</pre></details>
        </section>
        <details v-if="hasLoadoutEvidence" data-testid="cn-report-loadout-lifecycle-source"><summary>装配Buff来源与受益角色</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.loadoutLifecycle,null,2) }}</pre></details>
        <section v-if="report.ordinaryCriticalHits?.length" data-testid="cn-report-ordinary-critical">
          <h3>普通暴击逐命中判定</h3><p>以来源属性和参考种子取样；本次是否暴击确定后，才执行暴击前效果并读取暴伤属性。未暴击时不使用此倍率，快照仍使用其原捕获属性。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>角色</th><th>种子</th><th>样本／暴击率（万分）</th><th>结果</th><th>暴伤属性倍率</th></tr></thead><tbody>
            <tr v-for="hit in report.ordinaryCriticalHits" :key="hit.hitKey" :data-critical-hit="hit.hitKey" :data-critical="String(hit.critical)"><td>{{ format(hit.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:hit.actorId}) }}</td><td>{{ hit.seed }}</td><td>{{ format(hit.randomRaw) }} / {{ format(hit.chanceRaw) }}</td><td>{{ hit.critical?'暴击':'未暴击' }}</td><td>{{ format(hit.criticalDamageAfterEvent??hit.criticalDamageBeforeEvent) }}</td></tr>
          </tbody></table></div><details><summary>普通暴击样本与阶段来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.ordinaryCriticalHits,null,2) }}</pre></details>
        </section>
        <section v-if="report.planningAdapter?.sourceInputPolicy" data-testid="cn-report-source-inputs">
          <h3>按来源窗口续接</h3><p>恢复输入许可或主技能按配置帧数停止后，按角色技能槽释放；连续桥接和直接派生仍按各自来源执行。基础冷却与能量另由核心核对。</p>
          <table><thead><tr><th>时间（秒）</th><th>语义输入</th><th>实际技能</th><th>方式</th></tr></thead><tbody>
            <tr v-for="input in report.postCounterInputs" :key="input.actionId"><td>{{ format(input.timeMs/1000) }}</td><td>{{ sourceInputLabels[input.inputType]??'普攻' }}</td><td>{{ report.planningAdapter.inputSkillNames?.[input.skillId]??`技能${input.skillId}` }}</td><td>{{ input.policy==='source-player-switch-entry-reference'?'切人触发':input.policy==='standing-main-player-stopped-reference'?'待机释放':'窗口续接' }}</td></tr>
          </tbody></table><details><summary>输入窗口来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.postCounterInputs,null,2) }}</pre></details>
        </section>
        <section v-if="report.playerSwitchState" data-testid="cn-report-player-switch">
          <h3>切人资格与玩家资源</h3>
          <p>按当前代码检查声明的主控／队伍状态、资源与两套CD；外部控制、镜头、空间许可和全局20ms先更新均为显式参考，尚非实机回执。当前默认角色行为树没有可达的切人能量改变量，不执行旧图的孤立扣1节点。</p>
          <table class="player-switch-table"><thead><tr><th>时间（秒）</th><th>主控实体</th><th>结果</th><th>切人能量</th><th>状态CD（秒）</th></tr></thead><tbody>
            <tr v-for="request in report.playerSwitchState.requests" :key="request.id"><td>{{ format(request.timeMs/1000) }}</td><td>{{ request.fromName??request.from }} → {{ request.toName??request.to }}</td><td :aria-label="request.accepted?'声明状态校验通过':request.reason">{{ request.accepted?'通过':request.reason }}</td><td>{{ request.before.energy }} → {{ request.after.energy }}</td><td>{{ format(Math.max(0,request.after.stateCooldownSeconds)) }}</td></tr>
          </tbody></table><details><summary>玩家切人状态、来源与恢复日志</summary><pre v-memo="[report]">{{ JSON.stringify(report.playerSwitchState,null,2) }}</pre></details>
        </section>
        <section v-if="report.playerSwitchExits" data-testid="cn-report-player-exits">
          <h3>切出与后台续招</h3>
          <p>主控在切人输入时变化；有合轴许可时保留当前技能，等待许可结束或6秒超时。退场星携就绪时随后施放；没有可用退场星携则执行来源0.45秒离场延时。独立尾击继续使用自己的时钟。更新阶段仍为参考，已识别元素的继承与清理见效果记录，其余待接。</p>
          <table><thead><tr><th>切出（秒）</th><th>合轴许可</th><th>等待结束（秒）</th><th>离场完成（秒）</th></tr></thead><tbody>
            <tr v-for="exit in report.playerSwitchExits.exits" :key="exit.requestId"><td>{{ format(exit.timeMs/1000) }}</td><td>{{ exit.canSwapAtSwitch?'有':'无' }}</td><td>{{ exit.waitEndedAtMs==null?'观察内未到达':format(exit.waitEndedAtMs/1000) }}</td><td>{{ exit.leftAtMs==null?'观察内未到达':format(exit.leftAtMs/1000) }}</td></tr>
          </tbody></table><details><summary>切出状态与来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.playerSwitchExits,null,2) }}</pre></details>
        </section>
        <section v-if="report.teamSwitches" data-testid="cn-report-team-switches">
          <h3>队伍前台窗口与自动星携</h3>
          <table><thead><tr><th>切人（秒）</th><th>角色</th><th>星携</th><th>结果</th><th>实际释放（秒）</th></tr></thead><tbody>
            <tr v-for="(release,index) in report.teamSwitches.releases" :key="index"><td>{{ format(release.timeMs/1000) }}</td><td>{{ release.characterName??release.characterId }}</td><td>{{ release.triggerPhase==='on-enter'?'入场':'退场' }}</td><td>{{ release.triggered?'自动施放':release.reason==='star-carry-cooldown'?'冷却未恢复，已跳过':release.reason==='no-owned-star-carry-slot'?'无对应槽位':'未触发' }}</td><td>{{ release.actualStartMs==null?'—':format(release.actualStartMs/1000) }}</td></tr>
          </tbody></table>
          <details><summary>前台窗口与派生来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.teamSwitches,null,2) }}</pre></details>
        </section>
        <section v-if="report.groundDodge" data-testid="cn-report-dodge">
          <h3>闪避连续使用次数</h3>
          <p>地面点按、无来袭参考；有方向与无方向闪避同时消耗两个槽位的次数。初始按已闲置且可用处理，冷却按全局20ms网格在输入前更新；未对照服务器初始状态。完美闪避、魔女时间、长按冲刺与空中派生待接入。</p>
          <p v-for="pool in report.groundDodge.pools" :key="pool.sourceSlot">槽{{ pool.sourceSlot }}：{{ pool.hintMs }}ms内{{ pool.maxCount }}次，耗尽后基础冷却{{ pool.cooldownMs }}ms。</p>
          <table><thead><tr><th>时间（秒）</th><th>实际闪避</th><th>两槽剩余次数</th><th>冷却剩余（秒）</th></tr></thead><tbody>
            <tr v-for="cast in report.groundDodge.casts" :key="cast.actionId"><td>{{ format(cast.timeMs/1000) }}</td><td>{{ report.planningAdapter?.inputSkillNames?.[cast.skillId]??`技能${cast.skillId}` }}</td><td>{{ cast.poolsAfter.map(p=>`${p.sourceSlot}：${p.count}`).join('／') }}</td><td>{{ cast.poolsAfter.map(p=>format(Math.max(0,p.remainingMs)/1000)).join('／') }}</td></tr>
          </tbody></table><details><summary>闪避冷却与恢复来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.groundDodge,null,2) }}</pre></details>
        </section>
        <section v-if="report.inputControls" data-testid="cn-report-input-controls">
          <h3>技能镜头与输入限制</h3>
          <p>{{ report.inputControls.cameraPolicy === 'source-timeline-immediate-reference' ? '按来源镜头即时接管参考' : '按跳过技能镜头参考' }}；实际异步镜头接管尚未实测。输入许可与输入屏蔽分别核对，屏蔽在来源结束或动作取消时解除。</p>
          <table><thead><tr><th>动作</th><th>限制类型</th><th>首次／末次屏蔽（秒）</th><th>解除（秒）</th></tr></thead><tbody>
            <tr v-for="window in report.inputControls.ignoreWindows" :key="window.id"><td>{{ report.planningAdapter?.inputSkillNames?.[window.skillId] ?? `技能${window.skillId}` }}</td><td>{{ window.blockedInputNames.join('、') }}</td><td>{{ window.firstBlockedAtMs == null ? '未启用' : `${format(window.firstBlockedAtMs/1000)}／${format(window.lastBlockedAtMs/1000)}` }}</td><td>{{ format(window.endMs/1000) }}</td></tr>
          </tbody></table><details><summary>镜头与输入屏蔽来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.inputControls,null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.freeze?.length || report.effects?.freezeAdmissions?.length" data-testid="cn-report-freeze">
          <h3>冻结与输入窗口</h3><p>此处显示本次已结算的冻结。动作占轴与后续可输入时点使用同一时钟。</p>
          <p v-if="report.effects?.freezeAdmissions?.some(event=>event.admitted===false)" data-testid="cn-report-freeze-rejected">{{ (report.effects?.freezeAdmissions??[]).filter(event=>event.admitted===false).length }} 次冻结请求未满足施放者前台条件，未应用。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>冻结对象</th><th>来源方式</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.freeze" :key="`${event.eventId}:${event.sourceKey}:${event.kind}:${event.id}`" :data-element-id="event.elementId" :data-injection-kind="event.injectionKind"><td>{{ format(event.timeMs/1000) }}</td>
              <td>{{ event.kind==='enemy'?'目标':event.kind==='bullet'?'弹体':report.summonedItems?.some(item=>item.instanceId===event.id)?'召唤物':event.actorId==null?'角色':event.id===event.actorId?propertyRecipient({actorId:event.id}):'独立实体' }}</td>
              <td>{{ ({own:'自身效果',target:'命中效果','bullet-target':'弹体命中'})[event.injectionKind] ?? '未记录' }}</td><td>{{ event.accepted?'生效':event.reason==='shorter-than-remaining'?'保留已有更长冻结':'未生效' }}</td></tr>
          </tbody></table></div>
          <details data-testid="cn-report-freeze-source"><summary>冻结与触发条件来源</summary><pre v-memo="[report]">{{ JSON.stringify({requests:report.effects?.freeze,admissions:report.effects?.freezeAdmissions},null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.layers?.some(event=>event.kind==='native-presentation-source'&&event.receiverPolicy==='source-direct-own-all-heroes-reference')" data-testid="cn-report-all-hero-feedback">
          <h3>全队反馈来源</h3><p>按实际施放者和接收者记录；画面反馈尚未渲染，不改变伤害或占轴。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>施放者</th><th>接收者</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in (report.effects?.layers??[]).filter(row=>row.kind==='native-presentation-source'&&row.receiverPolicy==='source-direct-own-all-heroes-reference')" :key="event.id" :data-feedback-target="event.targetEntityId">
              <td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.admitted?'已记录，未渲染':'施放者不在前台' }}</td>
            </tr>
          </tbody></table></div>
          <details><summary>全队反馈记录</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.layers??[]).filter(event=>event.kind==='native-presentation-source'&&event.receiverPolicy==='source-direct-own-all-heroes-reference'),null,2) }}</pre></details>
        </section>
        <section v-if="report.mainSkillLifecycles?.length" data-testid="cn-report-main-lifecycles">
          <h3>主技能停止与待机</h3><p>按当前技能／形态配置的帧数停止；主角色仍然保留，独立尾击按自身生命周期运行。完整衔接不计为伤害打断。时点包含本参考场景中实际经过的冻结。</p>
          <table><thead><tr><th>技能</th><th>配置帧数</th><th>结束帧</th><th>时间（秒）</th><th>结束方式</th></tr></thead><tbody>
            <tr v-for="life in report.mainSkillLifecycles" :key="life.actionId" :data-life-action-id="life.actionId"><td><span class="life-action-name"><strong>{{ lifePresentation(life).standardName }}</strong><small v-if="lifePresentation(life).name&&lifePresentation(life).name!==lifePresentation(life).standardName">{{ lifePresentation(life).name }}</small></span></td><td>{{ life.configuredFrameCount }}</td><td>{{ life.finalFrame }}</td><td>{{ life.stoppedAtMs==null?'未确认':format(life.stoppedAtMs/1000) }}</td><td>{{ lifeEndLabel(life) }}</td></tr>
          </tbody></table><details><summary>主技能停止来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.mainSkillLifecycles,null,2) }}</pre></details>
        </section>
        <details v-if="skillStopEvents.length" data-testid="cn-report-skill-stop-events"><summary>技能结束事件</summary><pre v-memo="[report]">{{ JSON.stringify(skillStopEvents,null,2) }}</pre></details>
        <section v-if="report.planningAdapter?.skillConfiguration" data-testid="cn-report-skill-levels">
          <h3>拥有技能等级</h3>
          <table><thead><tr><th>技能</th><th>基础</th><th>星赐加级</th><th>实际</th></tr></thead><tbody>
            <tr v-for="slot in report.planningAdapter.skillConfiguration.slots" :key="slot.skillId"><td>{{ slot.label }}</td><td>{{ report.planningAdapter.skillConfiguration.baseLevels[slot.skillId] }}</td><td>{{ report.planningAdapter.skillConfiguration.runeBonuses[slot.skillId] }}</td><td>{{ report.planningAdapter.skillConfiguration.levels[slot.skillId] }}</td></tr>
          </tbody></table><p>重击与连段派生按所属技能等级计算。</p>
        </section>
        <section v-if="report.gradeSkillReplacements?.length" data-testid="cn-report-grade-skill-replacement">
          <h3>定弦技能替换与充能</h3>
          <p>排轴仍保存原动作输入，执行按本弦替换技能。充能采用闲置回满、无额外冷却修正的参考初态，未读取服务器剩余冷却。</p>
          <table><thead><tr><th>时间（秒）</th><th>动作</th><th>配置／成长等级</th><th>释放后充能</th><th>恢复周期</th></tr></thead><tbody>
            <tr v-for="event in report.gradeSkillReplacements" :key="event.actionId"><td>{{ format(event.timeMs/1000) }}</td><td>星鸣技</td><td>{{ event.configurationLevel }}／{{ event.effectiveLevel }}</td><td>{{ event.chargeBefore }} → {{ event.chargeAfter }}／{{ event.maximum }}</td><td>{{ format(event.cooldownMs/1000) }}秒</td></tr>
          </tbody></table><details><summary>技能映射、等级与充能来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.gradeSkillReplacements,null,2) }}</pre></details>
        </section>
        <section v-if="report.triggeredSkillCasts?.length||report.effects?.layers?.some(event=>event.kind==='native-after-damage-skill-condition')" data-testid="cn-report-triggered-skill-casts">
          <h3>技能自动派生</h3><p>命中追击按实际命中触发，施加时派生按实际效果回执触发；跨输入时单独显示片段，保存仍使用原输入。</p>
          <table><thead><tr><th>触发时刻（秒）</th><th>触发方式</th><th>执行</th></tr></thead><tbody>
            <tr v-for="event in report.triggeredSkillCasts" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ event.triggerPhase==='zero'?'施加时即时派生':event.triggerPhase==='event'?'元素事件派生':event.triggerPhase==='time'?'计时派生':'命中后追击' }}</td><td>{{ event.executionStatus==='expanded-action'?'已执行派生':event.executionStatus==='rejected-background-owner'?'后台施放受限':event.castAdmitted?'尚待接入':'当前技能不允许打断' }}</td></tr>
          </tbody></table><details><summary>触发效果、技能槽与主技能切换来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.triggeredSkillCasts,null,2) }}</pre></details>
          <div v-if="report.effects?.layers?.some(event=>event.kind==='native-after-damage-skill-condition')" class="report-table-scroll" data-testid="cn-report-triggered-skill-conditions">
            <table><thead><tr><th>判定时刻（秒）</th><th>角色</th><th>目标标记</th><th>追击条件</th></tr></thead><tbody>
              <tr v-for="event in (report.effects?.layers??[]).filter(row=>row.kind==='native-after-damage-skill-condition')" :key="event.id" :data-condition-element-id="event.elementId" :data-condition-passed="event.passed"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ event.checks.every(check=>check.count>0)?'已有标记':'缺少标记' }}</td><td>{{ event.passed?'条件满足':'条件未满足，不触发追击' }}</td></tr>
            </tbody></table><details><summary>追击条件来源</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.layers??[]).filter(event=>event.kind==='native-after-damage-skill-condition'),null,2) }}</pre></details>
          </div>
        </section>
        <section v-if="passiveSkillRows.length" data-testid="cn-report-triggered-passives">
          <h3>并行追击</h3><p>主动作继续执行，追击的实际命中单独计入结果。</p>
          <div class="report-table-scroll"><table><thead><tr><th>开始（秒）</th><th>施放角色</th><th>效果来源</th><th>实际命中／伤害</th><th>结束（秒）</th><th>结束原因</th></tr></thead><tbody>
            <tr v-for="event in passiveSkillRows" :key="event.id" :data-passive-actor-id="event.actorId" :data-passive-hit-count="event.hitCount" :data-passive-extra-hit-count="event.extraHitCount"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ propertyRecipient({actorId:event.triggerSourceActorId}) }}</td><td>{{ event.hitCount }} 次／{{ format(event.hpDamage) }}<div v-if="event.extraHitCount">追加 {{ event.extraHitCount }} 次／{{ format(event.extraHpDamage) }}</div></td><td>{{ event.stoppedAtMs==null?'—':format(event.stoppedAtMs/1000) }}</td><td>{{ event.termination==='source-empty-validity-control-change'?'切人结束':event.termination==='source-passive-restart'?'再次触发':event.observationIncomplete?'观察尚未结束':'正常结束' }}</td></tr>
          </tbody></table></div>
          <details><summary>追击的触发、命中与结束记录</summary><pre v-memo="[report]">{{ JSON.stringify(passiveSkillRows,null,2) }}</pre></details>
        </section>
        <section v-if="report.gradeAttributes?.length" data-testid="cn-report-grade-attributes">
          <h3>定弦静态属性</h3><p>按当前表的已解锁定弦条目累计，服务端属性模块尚未对照。</p>
          <article v-for="grade in report.gradeAttributes" :key="grade.actorId">
            <p>{{ grade.source.grade }}弦</p>
            <table><thead><tr><th>属性</th><th>来源增量</th></tr></thead><tbody>
              <tr v-for="(value,id) in grade.attributes" :key="id"><td>{{ grade.attributeDisplay?.[id]?.name??gradeAttributeLabels[id]??id }}</td><td>{{ grade.attributeDisplay?.[id]?.value??(Number(id)===229?value:`${value/100}%`) }}</td></tr>
            </tbody></table>
            <details><summary>定弦属性来源</summary><pre>{{ JSON.stringify(grade,null,2) }}</pre></details>
          </article>
        </section>
        <section v-if="report.effects?.heroGradeElements?.some(event=>event.policy==='source-current-grade-initial-elements-reference')" data-testid="cn-report-grade-initialization">
          <h3>定弦初始化</h3>
          <p v-for="event in (report.effects?.heroGradeElements??[]).filter(event=>event.policy==='source-current-grade-initial-elements-reference')" :key="event.id">{{ event.grade }}弦：按本级完整列表初始化 {{ event.elementIds.length }} 项，未重复累加前弦列表。</p>
          <p>按来源声明在第一被动和动作前初始化；实际准入与属性变化记录在本次结果中，尚未对照服务器初始化回执。第二被动未接线。</p>
          <details><summary>定弦初始化来源</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.heroGradeElements??[]).filter(event=>event.policy==='source-current-grade-initial-elements-reference'),null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.heroGradeElements?.some(event=>event.policy==='preloaded-source-declared-reference'||event.triggerElementId===101010222)" data-testid="cn-report-grade-six-effects">
          <h3>六弦超限会心与初始效果</h3>
          <p>初始元素按当前表声明预载，尚未取得服务器初始回执。新增的15%超限会心率参与触发当次的判定；再次触发刷新15秒持续时间。</p>
          <p>伤害前触发 {{ (report.effects?.heroGradeElements??[]).filter(e=>e.operation==='before-damage'&&e.admitted).length }} 次。</p>
          <p v-for="effect in report.activeHeroGradeEffects" :key="effect.effectId">观察截至 {{ format(report.observationEndMs / 1000) }} 秒时仍在持续，计划于 {{ format(effect.expiresAtMs / 1000) }} 秒结束。</p>
          <table><thead><tr><th>时间（秒）</th><th>会心Buff层数</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.heroGradeLifecycle" :key="event.eventId"><td>{{ format(event.timeMs / 1000) }}</td><td>{{ event.stackBefore }} → {{ event.stackAfter }}</td></tr>
          </tbody></table>
          <details><summary>初始声明与触发来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.heroGradeElements,null,2) }}</pre></details>
        </section>
        <details v-if="markEvents.length" data-testid="cn-report-mark-ledger"><summary>印记库存变化（{{ markEvents.length }}）</summary>
          <table><thead><tr><th>时间（秒）</th><th>印记</th><th>事件</th><th>库存</th></tr></thead><tbody>
            <tr v-for="event in markEvents" :key="event.key"><td>{{ format(event.timeMs / 1000) }}</td><td>{{ event.mark }}</td><td>{{ markEventLabels[event.kind] || event.kind }}</td><td>{{ event.before }} → {{ event.after }}</td></tr>
          </tbody></table>
        </details>
        <details v-if="report.effects?.counters?.length||layerControlRequests.length" data-testid="cn-report-native-counters"><summary>资源与状态层数（{{ report.effects?.counters?.length??0 }}条状态变化／{{ layerControlRequests.length }}条技能请求）</summary>
          <table v-if="report.effects?.counters?.length" class="native-counter-table"><thead><tr><th>时间（秒）</th><th>来源状态</th><th>层数</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.counters" :key="event.id" :data-element-id="event.elementId"><td>{{ format(event.timeMs / 1000) }}</td>
              <td :data-cn-tooltip="event.effectName">{{ counterName(event.effectName) }}</td><td>{{ event.before }} → {{ event.after }} / {{ event.maxStacks }}</td></tr>
          </tbody></table>
          <section v-if="layerControlRequests.length" data-testid="cn-report-layer-control-requests">
            <h4>技能层数操作</h4><p>实际持有量受层数上限与接收状态等条件影响。</p>
            <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>来源动作</th><th>状态</th><th>请求层数</th><th>结果</th></tr></thead><tbody>
              <tr v-for="event in layerControlRequests" :key="event.id" :data-layer-control-id="event.elementId" :data-layer-action-id="event.actionId" :data-layer-applied="event.applied">
                <td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }} · {{ layerControlActionName(event) }}</td>
                <td>{{ (event.layerTargets??[]).map(target=>counterName(target.effectName)).join('、')||'状态层数' }}</td><td>{{ event.amount?.value??'—' }}</td><td>{{ layerControlResult(event) }}</td>
              </tr>
            </tbody></table></div><details><summary>技能层数操作来源</summary><pre v-memo="[report]">{{ JSON.stringify(layerControlRequests,null,2) }}</pre></details>
          </section>
          <details><summary>状态来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.counters,null,2) }}</pre></details>
        </details>
        <details v-if="report.effects?.commonMarkHits?.length" data-testid="cn-report-common-mark-hits"><summary>通用引爆与周期结算</summary>
          <table><thead><tr><th>时间（秒）</th><th>效果</th><th>伤害</th><th>回能</th></tr></thead><tbody>
            <tr v-for="hit in report.effects?.commonMarkHits" :key="hit.hitKey" :data-mark-kind="hit.kind">
              <td>{{ format(hit.timeMs/1000) }}</td><td>{{ markHitLabels[hit.kind]??'印记效果' }}</td><td>{{ format(hit.enemyHpDamage) }}</td><td>{{ format(hit.selfEnergyChange) }}</td>
            </tr>
          </tbody></table><details><summary>结算来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.commonMarkHits,null,2) }}</pre></details>
        </details>
        <details v-if="report.effects?.consumePacks?.length" data-testid="cn-report-consume-packs"><summary>印记检查、消费与分支</summary>
          <table><thead><tr><th>时间（秒）</th><th>施放者</th><th>选中印记</th><th>选中／扣除</th><th>分支</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.consumePacks" :key="event.id" :data-pack-pet-cast="event.nativePetCastId">
              <td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.nativePetInstanceId??event.actorId}) }}</td><td>{{ nativeMarkName(event.selectedElementId) }}</td>
              <td>{{ event.selectedCount ?? 0 }} / {{ event.consumedCount ?? 0 }}</td><td>{{ event.admission?.admitted===false?'条件未满足':event.hasExecutedTarget===false?'本次无目标结算':event.selectedCount?'有印记':Object.values(event.inventory??{}).some(count=>count>0)?'印记不足':'无印记' }}</td></tr>
          </tbody></table><details><summary>检查、消费与载荷来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.consumePacks,null,2) }}</pre></details>
        </details>
        <details v-if="report.enemyShields?.finalState?.length" data-testid="cn-report-enemy-shields"><summary>敌方护盾 · 观察终点</summary>
          <p>真实伤害直接扣生命，不消耗这里记录的数值盾或次数盾。</p>
          <div class="report-table-scroll"><table class="enemy-shield-table"><thead><tr><th>类型</th><th>剩余量</th></tr></thead><tbody>
            <tr v-for="shield in report.enemyShields.finalState" :key="shield.id" :data-enemy-shield-id="shield.id" :data-shield-remaining="shield.remaining">
              <td>{{ shield.kind==='value'?'数值盾':'次数盾' }}</td><td>{{ format(shield.remaining) }}</td>
            </tr>
          </tbody></table></div>
          <details data-testid="cn-report-enemy-shield-source"><summary>护盾结算来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.enemyShields,null,2) }}</pre></details>
        </details>
        <details v-if="Object.values(report.actorShields??{}).some(state=>state.history.length||state.finalState.some(shield=>shield.remaining>0))" data-testid="cn-report-actor-shields"><summary>{{ report.nativePets?.instances?.some(pet=>report.actorShields[pet.instanceId]?.history.length) ? '角色与奇波护盾' : '角色护盾' }}</summary>
          <p v-if="report.sourcePlayer">共享盾由队伍持有，随前台角色转移；当前场景无来袭伤害。</p>
          <p v-for="event in (report.effects?.layers??[]).filter(event=>event.kind==='native-source-player-shield')" :key="event.id">{{ format(event.timeMs/1000) }}秒<template v-if="event.operation==='overlie'">叠加{{ event.effectName ? `「${event.effectName}」` : '' }}共享盾：实际增加 {{ format(event.addedAmount) }}，剩余 {{ format(event.amount) }}。</template><template v-else>生成 {{ format(event.amount) }} {{ event.effectName ? `「${event.effectName}」` : '' }}共享盾，{{ event.lifetime?.value<0?'永久':`持续 ${format(event.lifetime?.value/1000)} 秒` }}。</template></p>
          <details v-if="report.sourcePlayer" data-testid="cn-report-source-player-elements"><summary>共享盾持有与到期</summary><pre v-memo="[report]">{{ JSON.stringify(report.sourcePlayer.elements,null,2) }}</pre></details>
          <section v-for="(state,actorId) in report.actorShields" :key="actorId">
            <p>{{ propertyRecipient({actorId}) }} · 当前盾值：{{ state.finalState.reduce((sum,shield)=>sum+shield.remaining,0) }}</p>
            <table><thead><tr><th>时间（秒）</th><th>变化</th><th>盾值</th></tr></thead><tbody>
              <tr v-for="event in state.history.filter(event=>['grant','overlie'].includes(event.operation))" :key="event.eventId"><td>{{ format(event.timeMs/1000) }}</td>
                <td>{{ event.operation==='overlie'?'叠加':transferredShieldIds.has(event.shieldId)?'转入':event.replaced.length?'刷新':'生成' }}</td><td>{{ event.after.find(shield=>shield.id===event.shieldId)?.remaining }}</td></tr>
            </tbody></table>
          </section><details><summary>护盾来源与状态</summary><pre v-memo="[report]">{{ JSON.stringify(report.actorShields,null,2) }}</pre></details>
        </details>
        <details v-if="report.effects?.afterDamageTriggers?.length" data-testid="cn-report-after-damage-triggers"><summary>命中后触发</summary>
          <table><thead><tr><th>时间（秒）</th><th>效果</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.afterDamageTriggers" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ event.effectName }}</td></tr>
          </tbody></table><details><summary>伤害与效果来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.afterDamageTriggers,null,2) }}</pre></details>
        </details>
        <details v-if="report.normalInputGestures?.length" data-testid="cn-report-normal-input-gestures" open><summary>普攻短按</summary>
          <div class="report-table-scroll"><table><thead><tr><th>角色</th><th>按下（秒）</th><th>按压与松开（秒）</th><th>释放</th></tr></thead><tbody>
            <tr v-for="input in report.normalInputGestures" :key="input.actionId" :data-normal-action-id="input.actionId" :data-normal-press-ms="input.timeMs">
              <td>{{ propertyRecipient(input) }}</td><td>{{ format(input.events[0].timeMs/1000) }}</td><td>{{ format(input.timeMs/1000) }}</td>
              <td>短按衔接普攻</td>
            </tr>
          </tbody></table></div>
          <details><summary>短按输入来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.normalInputGestures,null,2) }}</pre></details>
        </details>
        <details v-if="report.chargingInputs?.length" data-testid="cn-report-charging-inputs" open><summary>蓄力与释放</summary>
          <div class="report-table-scroll"><table><thead><tr><th>角色</th><th>方式</th><th>松开输入（秒）</th><th>后继开始（秒）</th><th>结果</th></tr></thead><tbody>
            <tr v-for="input in report.chargingInputs" :key="input.actionId" :data-charge-action-id="input.actionId" :data-charge-status="input.status"
              :data-charge-duration-ms="input.durationMs" :data-charge-input-ms="input.inputTimeMs" :data-charge-time-ms="input.timeMs">
              <td>{{ propertyRecipient(input) }}</td><td>{{ input.mode==='automatic-source-hold'?'持续原动作':input.mode==='automatic-source-final-stage'?'来源末段':`${input.durationMs}ms` }}</td>
              <td>{{ input.inputTimeMs==null?'—':format(input.inputTimeMs/1000) }}</td><td>{{ (input.timeMs??input.sourceFollowupStartedAtMs)==null?'—':format((input.timeMs??input.sourceFollowupStartedAtMs)/1000) }}</td>
              <td>{{ input.status==='source-hold-body'?'按本体执行':input.status==='source-release-resolved'?'已衔接后继':input.status==='source-release-ignored'?(input.reason==='source-followup-started-before-release'?'已自动衔接':'松开未触发衔接'):input.status==='cancelled-before-release'?'蓄力取消':'释放待确认' }}</td>
            </tr>
          </tbody></table></div>
          <p v-if="report.chargingInputs.some(input=>input.status==='source-release-unresolved')">蓄力释放尚未确定，请检查持有时长与观察范围。</p>
          <p v-if="report.chargingInputs.some(input=>input.status==='source-release-ignored'&&input.reason!=='source-followup-started-before-release')">该次松开时没有可响应的蓄力窗口，动作继续按本体执行。</p>
          <p v-if="report.chargingInputs.some(input=>input.status==='source-release-ignored'&&input.reason==='source-followup-started-before-release')">动作已按来源自动衔接，之后松开不再触发新的后继。</p>
          <details><summary>蓄力与后继来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.chargingInputs,null,2) }}</pre></details>
        </details>
        <details v-if="ownerEventTriggers.length" data-testid="cn-report-owner-event-triggers"><summary>技能与状态触发</summary>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>角色</th><th>事件</th><th>效果</th><th>条件／持续</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in ownerEventTriggers" :key="event.id" :data-trigger-element-id="event.elementId" :data-event-element-id="event.eventElementId"
              :data-trigger-passed="event.passed" :data-target-in-skill="event.targetInSkill" :data-execution-deferred="event.executionDeferred" :data-time-ms="event.timeMs">
              <td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ event.executionDeferred?(event.eventType===4?'受伤后监听':'受伤前监听'):event.kind==='native-source-listener-dispel'?'监听移除':event.kind==='native-owner-time-trigger'?'计时触发':event.eventType===10?'获得元素':event.eventType===6?'技能结束':'增益移除' }}</td><td>{{ event.effectName }}</td>
              <td><template v-if="event.executionDeferred">{{ event.configuredDurationMs<0?'无限时长':`${format(event.configuredDurationMs/1000)}秒` }}<span v-if="Number.isFinite(event.lifetime?.expiresAtMs)"> · 至{{ format(event.lifetime.expiresAtMs/1000) }}秒</span></template>
                <template v-else-if="event.conditionElementIds?.length">{{ event.conditionMode===2?'需未持有条件标记':'需持有条件标记' }}</template><template v-else-if="typeof event.targetInSkill==='boolean'">{{ propertyRecipient({actorId:event.targetEntityId}) }} · {{ event.targetInSkill?'处于技能状态':'未处于技能状态' }}</template><template v-else>—</template></td>
              <td>{{ event.executionDeferred?'受伤／反击暂缓':event.kind==='native-source-listener-dispel'?'已移除':event.passed?'触发':'条件未满足' }}</td>
            </tr>
          </tbody></table></div><details><summary>触发与条件来源</summary><pre v-memo="[report]">{{ JSON.stringify(ownerEventTriggers,null,2) }}</pre></details>
        </details>
        <section v-if="report.effects?.entryConditions?.length" data-testid="cn-report-entry-effects">
          <h3>入场定弦效果与生命周期</h3>
          <p v-for="condition in report.effects?.entryConditions" :key="condition.id">{{ format(condition.timeMs / 1000) }} 秒 · {{ condition.grade }}弦 · 二弦效果{{ condition.admitted ? '生效' : '未触发' }}</p>
          <p>攻击Buff按自身持续时间保留；短期入场Buff包到期不移除其永久注入的子效果。</p>
          <table><thead><tr><th>时间（秒）</th><th>效果</th><th>层数变化</th></tr></thead><tbody>
            <tr v-for="event in report.effects?.entryLifecycle" :key="event.eventId"><td>{{ format(event.timeMs / 1000) }}</td><td>{{ event.effectName }}</td><td>{{ event.stackBefore }} → {{ event.stackAfter }}</td></tr>
          </tbody></table>
          <details><summary>入场条件、叠层与风印记来源</summary><pre v-memo="[report]">{{ JSON.stringify({ conditions: report.effects?.entryConditions, properties: report.effects?.actorProperties, wind: report.effects?.wind }, null, 2) }}</pre></details>
        </section>
        <section v-if="report.targetWeakBreak" data-testid="cn-report-weak-break">
          <h3>目标击破与韧性恢复</h3>
          <p>当前模板参考：{{ format(report.targetWeakBreak.parameters?.breakSeconds) }}秒恢复、{{ format(report.targetWeakBreak.parameters?.endSeconds) }}秒结束期；按20ms更新判定状态变化，实际时点见下表。</p>
          <p>观察结束时：{{ weakStateLabels[report.targetWeakBreak.state] || report.targetWeakBreak.state }}，韧性 {{ format(report.targetWeakBreak.currentPoint) }} / {{ format(report.targetWeakBreak.maximumPoint) }}。</p>
          <div class="report-table-scroll"><table class="weak-break-table"><thead><tr><th>时间（秒）</th><th>原状态</th><th>新状态</th></tr></thead><tbody>
            <tr v-for="event in report.targetWeakBreak.transitions" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ weakStateLabels[event.from] || event.from }}</td><td>{{ weakStateLabels[event.to] || event.to }}</td></tr>
            <tr v-if="!report.targetWeakBreak.transitions.length"><td colspan="3">本次未进入击破状态</td></tr>
          </tbody></table></div>
          <details><summary>击破时钟与来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.targetWeakBreak,null,2) }}</pre></details>
        </section>
        <section v-if="report.targetWeakBreak?.jointStrike" data-testid="cn-report-joint-strike-windows">
          <h3>目标合击窗口</h3>
          <p>{{ report.targetWeakBreak.jointStrike.target.name }} · 大合击阈值 {{ format(report.targetWeakBreak.jointStrike.target.largeThreshold/100) }}%</p>
          <div class="report-table-scroll"><table class="weak-break-table"><thead><tr><th>类型</th><th>韧性阈值</th><th>开放（秒）</th><th>关闭（秒）</th></tr></thead><tbody>
            <tr v-for="window in report.targetWeakBreak.jointStrike.windows" :key="window.id">
              <td>{{ window.kind==='break'?'大合击':'合击点' }}</td><td>{{ format(window.threshold) }}</td>
              <td>{{ format(window.openedAtMs/1000) }}</td><td>{{ window.closedAtMs==null?'观察结束时开放':format(window.closedAtMs/1000) }}</td>
            </tr>
            <tr v-if="!report.targetWeakBreak.jointStrike.windows.length"><td colspan="4">本次未开放目标合击窗口</td></tr>
          </tbody></table></div>
        </section>
        <section v-if="report.postCounterInputs?.some(input=>input.jointStrike)" data-testid="cn-report-joint-strike-casts">
          <h3>星结合击</h3>
          <div class="report-table-scroll"><table class="weak-break-table"><thead>
            <tr><th>角色</th><th>奇波</th><th>输入（秒）</th><th>配对起手（秒）</th></tr>
          </thead><tbody>
            <tr v-for="{jointStrike: strike} in report.postCounterInputs.filter(input=>input.jointStrike)" :key="strike.actionId">
              <td>{{ strike.characterName ?? propertyRecipient({actorId:strike.actorId}) }}</td><td>{{ propertyRecipient({actorId:strike.petInstanceId}) }}</td>
              <td>{{ format(strike.timeMs/1000) }}</td><td>{{ format(strike.castAtMs/1000) }}</td>
            </tr>
          </tbody></table></div>
        </section>
        <details v-if="report.targetWeakBreak?.elementTransitions?.length" data-testid="cn-report-weak-point">
          <summary>破绽出现、消费与移除</summary>
          <p>破绽按原生更新出现，可被符合技能标签的命中消费；它的存在窗口与通用击破增伤分别计算。</p>
          <div class="report-table-scroll"><table class="weak-break-table"><thead><tr><th>时间（秒）</th><th>状态</th><th>变化</th></tr></thead><tbody>
            <tr v-for="event in report.targetWeakBreak.elementTransitions" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ event.name }}</td><td>{{ event.operation==='apply'?'出现':event.operation==='consume'?'命中消费':'阶段结束移除' }}</td></tr>
          </tbody></table></div><details><summary>状态来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.targetWeakBreak.elementTransitions,null,2) }}</pre></details>
        </details>
        <div class="metrics">
          <div v-for="m in metrics" :key="m.key">
            <span>{{ m.label }}<template v-if="m.key==='selfEnergy' && selected?.actorId">（{{ propertyRecipient(selected) }}）</template></span>
            <strong>{{ format(selected?.after?.[m.key]?.currentValue) }}</strong>
          </div>
        </div>
        <p v-if="hasFormalResourceCurves" class="notice" data-testid="cn-mechanism-resource-curves-delegated">
          敌方韧性与各角色 SP 曲线已在上方「敌方韧性与全队能量曲线」（<code>report.resourceCurves</code>）按核心同帧终态与分角色序列独立绘制；此处仅保留结算事件游标与逐笔快照 <code>before / after</code> 原始证据核对，不再拼接混合资源 SVG。
        </p>
        <template v-else>
          <div v-for="m in metrics" :key="m.key" class="chart">
            <span>{{ m.label }}</span>
            <p v-if="m.key==='selfEnergy' && hasMixedSelfEnergyActors" class="notice" data-testid="cn-mechanism-mixed-energy-omitted">
              检测到多角色能量快照且当前旧战报缺少 <code>report.resourceCurves</code>，已跳过单线混合能量曲线绘制。
            </p>
            <svg v-else viewBox="0 0 800 90" preserveAspectRatio="none" role="img" :aria-label="`${m.label}时间曲线`"><path :d="curvePaths[m.key]" :stroke="m.color" fill="none" stroke-width="2"/><line v-if="selected" :x1="x(selected.timeMs)" :x2="x(selected.timeMs)" y1="0" y2="90" stroke="#94a3b8" stroke-dasharray="4"/></svg>
          </div>
        </template>
        <label class="cursor">结算事件 {{ report.snapshots.length ? cursor + 1 : 0 }} / {{ report.snapshots.length }} · {{ format((selected?.timeMs || 0)/1000) }} 秒
          <input v-model.number="cursor" type="range" min="0" :max="Math.max(0,report.snapshots.length-1)" :disabled="!report.snapshots.length" aria-label="选择结算事件"/>
        </label>
        <p v-if="report.actionCompletions?.some(action=>action.outsideObservationHitCount)" data-testid="cn-report-observation-boundary">本次结算截至 {{ format(report.observationEndMs/1000) }} 秒；另有 {{ report.actionCompletions.reduce((sum,action)=>sum+(action.outsideObservationHitCount??0),0) }} 次预览命中在观察窗之后，未计入本次结算，也不计为漏伤。</p>
        <details v-if="report.supersededDamageHits?.length" data-testid="cn-report-superseded-hits">
          <summary>被后续效果覆盖的周期命中（{{ report.supersededDamageHits.length }}）</summary>
          <p>旧周期被新效果替换，其后续伤害按来源停止结算，不计为动作打断。</p>
          <pre v-memo="[report]">{{ JSON.stringify(report.supersededDamageHits,null,2) }}</pre>
        </details>
        <section ref="settlementDetail" class="event-detail" data-testid="cn-report-event-detail" tabindex="-1">
          <h3>当前结算</h3>
          <p>{{ format((selected?.timeMs || 0)/1000) }} 秒 · {{ selected?.actionId || '无动作' }} · {{ trackLabels[selected?.trackKey] || selected?.trackKey || '无结算事件' }}</p>
          <table><thead><tr><th>状态</th><th>结算前</th><th>结算后</th><th>变化（后 − 前）</th></tr></thead>
            <tbody><tr v-for="m in metrics" :key="m.key"><td>{{ m.label }}</td><td>{{ format(selected?.before?.[m.key]?.currentValue) }}</td><td>{{ format(selected?.after?.[m.key]?.currentValue) }}</td><td>{{ format(change(m.key)) }}</td></tr></tbody></table>
          <h3>同一时刻的效果记录</h3><p>这些记录用于核对时序，不仅凭相同时间认定因果关系。</p>
          <p v-if="!nearbyEffects.length">该时刻没有已导出的效果记录。</p>
          <details v-for="entry in nearbyEffects" :key="entry.key"><summary>{{ effectLabels[entry.group] || entry.group }} · {{ eventLabel(entry.value) }}</summary><pre>{{ JSON.stringify(entry.value,null,2) }}</pre></details>
        </section>
        <details v-if="damagePropertyChecks.length" data-testid="cn-report-damage-property-conditions">
          <summary>按次伤害的条件属性</summary>
          <p>每次伤害单独检查目标状态；条件属性不视为常驻面板加成。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>角色</th><th>效果</th><th>目标条件</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in damagePropertyChecks" :key="event.id" :data-condition-source-id="event.elementId" :data-condition-passed="String(event.passed)"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.effectName }}</td><td>{{ damagePropertyConditionName(event) }}（{{ event.count }}）</td><td>{{ event.passed?'本次生效':'未满足' }}</td></tr>
          </tbody></table></div><details><summary>逐次检查来源</summary><pre v-memo="[report]">{{ JSON.stringify(damagePropertyChecks,null,2) }}</pre></details>
        </details>
        <details v-if="report.effects?.layers?.some(event=>['native-area-check','native-friendly-overlap','native-item-friendly-overlap'].includes(event.kind))" data-testid="cn-report-actor-areas">
          <summary>角色区域检查</summary><p>按当前静止、平地和在场成员参考检查范围，未观测真实碰撞与地形。已独立施加的增益按自己的寿命结束。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>来源角色</th><th>本次范围内角色</th></tr></thead><tbody>
            <tr v-for="event in (report.effects?.layers??[]).filter(event=>['native-area-check','native-friendly-overlap','native-item-friendly-overlap'].includes(event.kind))" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient({actorId:event.actorId}) }}</td><td>{{ [...(event.targetIds??event.targetEntityIds??[]),...(event.targetEntityInstanceIds??[])].map(id=>propertyRecipient({targetEntityId:id,actorId:id})).join('、')||'无' }}</td></tr>
          </tbody></table></div>
          <details><summary>区域检查来源</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.layers??[]).filter(event=>event.sourceAreaInstanceId||['native-friendly-overlap','native-item-friendly-overlap'].includes(event.kind)),null,2) }}</pre></details>
        </details>
        <section v-if="report.effects?.layers?.some(event=>event.kind==='native-property-layer-injection')" data-testid="cn-report-native-property-layers">
          <h3>角色／召唤物属性变化</h3>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>对象</th><th>效果</th><th data-cn-tooltip="有叠层结算时显示结算后的层数，其他行显示本次注入层数">层数</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in nativePropertyRows" :key="event.id" :data-native-property-operation="event.propertyRemoval?'remove':'apply'" :data-native-element-id="event.elementId"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.effectName }}<span v-if="event.calculationCondition">（{{ damagePropertyConditionName(event) }}）</span><details v-if="event.properties?.length"><summary>{{ propertyChanges(event).length }}项属性</summary><ul><li v-for="property in propertyChanges(event)" :key="property.index">{{ property.effectName }}</li></ul></details></td><td>{{ event.propertyRemoval?'—':event.stackAfter??event.layerCount }}</td><td>{{ event.propertyRemoval?(event.kind==='native-behavior-element-free'?'动作窗口结束':event.kind==='native-element-expiry'?'到期结束':event.kind==='native-source-exit-property-clear'?'来源离场':event.kind==='native-owned-property-remove'?'来源移除':'来源驱散'):event.blocked?'保留已有实例':event.applied?(event.calculationCondition?'按目标条件生效':event.combineType===3?'覆盖生效':event.combineType===1?'共存生效':event.combineType===5?'阻挡生效':'叠层生效'):'条件未满足' }}</td></tr>
          </tbody></table></div><details><summary>属性叠层来源</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.layers??[]).filter(event=>event.kind==='native-property-layer-injection'),null,2) }}</pre></details>
        </section>
        <section v-if="actionImmunityRows.length" data-testid="cn-report-action-immunity">
          <h3>动作免疫状态</h3>
          <div class="report-table-scroll"><table>
            <thead><tr><th>时间（秒）</th><th>接收者</th><th>效果</th><th>变化</th></tr></thead>
            <tbody>
              <tr v-for="event in actionImmunityRows" :key="event.id" :data-native-element-id="event.elementId">
                <td>{{ format(event.timeMs / 1000) }}</td>
                <td>{{ propertyRecipient(event) }}</td>
                <td>{{ event.effectName }}</td>
                <td>{{ event.kind === 'native-timed-type-filter' && event.expiresAtMs!=null ? `生效，${format(event.expiresAtMs / 1000)} 秒到期` : ['native-timed-type-filter','native-timed-tag-filter'].includes(event.kind) ? '生效' : event.kind === 'native-timed-element-filtered' ? '拦截自身伤害' : '解除' }}</td>
              </tr>
            </tbody>
          </table></div>
        </section>
        <section v-if="accumulatedEvents.length" data-testid="cn-report-accumulated-consume">
          <h3>累计印记消耗触发</h3>
          <p>只在记录器所属角色处于前台时计数；每次实际消耗最多触发一次，剩余额度保留。</p>
          <div class="report-table-scroll"><table><thead><tr><th>时间（秒）</th><th>角色</th><th>记录器</th><th>印记</th><th>本次消耗</th><th>累计／剩余额度</th><th>结果</th></tr></thead><tbody>
            <tr v-for="event in accumulatedEvents" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.effectName||event.elementId }}</td><td>{{ markNames[event.element]||event.element }}</td><td>{{ event.consumedCount??'—' }}</td><td>{{ event.totalCount }}／{{ event.credit }}</td><td>{{ event.triggered?'已触发':event.counted?'已计数':'未计数' }}</td></tr>
          </tbody></table></div><details><summary>消耗记录与增益来源</summary><pre v-memo="[report]">{{ JSON.stringify(accumulatedEvents,null,2) }}</pre></details>
        </section>
        <section v-if="specialStackEvents.length" data-testid="cn-report-special-stacks">
          <h3>印记补层与随机结果</h3>
          <p>按同一玩家最近获得的印记判断；满5层时先随机补一个未满类型，再补原类型。原类型补层不覆盖最近获得记录，随机结果按固定参考种子复算。</p>
          <table><thead><tr><th>时间（秒）</th><th>角色</th><th>最近获得</th><th>触发前层数</th><th>随机补层</th><th>原类型补层</th></tr></thead><tbody>
            <tr v-for="event in specialStackEvents" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.recentElementId?nativeMarkName(event.recentElementId):'无历史记录' }}</td><td>{{ event.comparisonCount??'—' }}</td><td>{{ event.selectedElementId?`${nativeMarkName(event.selectedElementId)} +1`:event.comparisonPassed&&event.candidates?.length===0?'可选类型均满层':'未触发' }}</td><td>{{ event.recentElementId?`${nativeMarkName(event.recentElementId)} +1（上限5层）`:'未触发' }}</td></tr>
          </tbody></table>
          <details><summary>补层来源与随机候选</summary><pre v-memo="[report]">{{ JSON.stringify(specialStackEvents,null,2) }}</pre></details>
        </section>
        <section v-if="sourceLightEvents.length" data-testid="cn-report-shared-light">
          <h3>光印记追加触发</h3>
          <p>初次获得即可触发，随后每5秒恢复一次追加资格，队员共享这次机会；重复获得不另开计时，伤害归入实际触发动作。</p>
          <table><thead><tr><th>时间（秒）</th><th>触发角色</th><th>印记获取角色</th><th>当时层数</th></tr></thead><tbody>
            <tr v-for="event in sourceLightEvents" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.acquisitionActorId?propertyRecipient({actorId:event.acquisitionActorId}):'未记录' }}</td><td>{{ event.count }}</td></tr>
          </tbody></table>
          <details><summary>光追加的获取与触发来源</summary><pre v-memo="[report]">{{ JSON.stringify(sourceLightEvents,null,2) }}</pre></details>
        </section>
        <section v-if="ownAdmissionRejections.length" data-testid="cn-report-own-admission-rejections">
          <h3>未通过自身施加条件</h3>
          <p>以下位移配置只作用敌方，实际接收者为本人，已在施加前被阵营条件拒绝，未执行位移或物理碰撞。</p>
          <table><thead><tr><th>时间（秒）</th><th>角色</th><th>效果来源</th><th>配置对象</th><th>实际接收者</th></tr></thead><tbody>
            <tr v-for="event in ownAdmissionRejections" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.elementId }}</td><td>敌方</td><td>本人</td></tr>
          </tbody></table>
          <details><summary>自身施加与拒绝来源</summary><pre v-memo="[report]">{{ JSON.stringify(ownAdmissionRejections,null,2) }}</pre></details>
        </section>
        <section v-if="report.effects?.layers?.some(event=>event.kind==='native-executor-exit-buff-clear')" data-testid="cn-report-exit-buff-clears">
          <h3>实际退场时清除的效果</h3>
          <p>按角色实际离场时点移除，并清理随附状态；独立状态按各自规则结算。</p>
          <table><thead><tr><th>时间（秒）</th><th>角色</th><th>效果</th><th>随附状态</th></tr></thead><tbody>
            <tr v-for="event in (report.effects?.layers??[]).filter(event=>event.kind==='native-executor-exit-buff-clear')" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ propertyRecipient(event) }}</td><td>{{ event.effectName }}</td><td>{{ event.count }}</td></tr>
          </tbody></table>
        </section>
        <section v-if="skillIndexRows.length" data-testid="cn-report-native-slots">
          <h3>技能形态、槽位替换与复原</h3>
          <p>按当前来源选择技能和形态，使用后恢复与实际离场清除分别记录。</p>
          <p v-if="(report.effects?.skillIndices??[]).some(event=>event.slot!=null)">到期使用声明的20ms未额外变速参考时钟；不是按配置毫秒直接截断。</p>
          <table><thead><tr><th>时间（秒）</th><th>槽位</th><th>实际技能</th><th>形态</th><th>方式</th></tr></thead><tbody>
            <tr v-for="event in skillIndexRows" :key="event.id"><td>{{ format(event.timeMs/1000) }}</td><td>{{ event.slot??'当前技能' }}</td><td>{{ event.skillId }}</td><td>{{ event.index }}</td><td>{{ event.slot!=null?(event.sourcePolicy==='native-base-slot-restore'?'复原':'替换'):event.operation==='source-field-exit-dispose'?'离场清除':event.operation==='apply'?'形态切换':'移除恢复' }}</td></tr>
          </tbody></table>
          <details><summary>持续时间来源</summary><pre v-memo="[report]">{{ JSON.stringify((report.effects?.skillIndices??[]).filter(event=>event.kind==='source-original-skill-duration'),null,2) }}</pre></details>
        </section>
        <details v-if="skillIndexRows.length" data-testid="cn-report-skill-index-source"><summary>形态与清除来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.effects?.skillIndices,null,2) }}</pre></details>
        <h3>动作与覆盖范围</h3>
        <table><thead><tr><th>动作</th><th>技能</th><th>开始／结束（秒）</th><th>已选／总指令</th></tr></thead>
          <tbody><tr v-for="a in report.actions" :key="a.id"><td>{{ a.id }}</td><td>{{ a.skillId }}</td><td>{{ format(a.startMs/1000) }} / {{ format(a.endMs/1000) }}</td><td>{{ coverage(a.id) }}</td></tr></tbody></table>
        <section v-if="report.independentSkillRequests?.length" data-testid="cn-report-independent-lifecycle">
          <h3>独立技能实例</h3>
          <p>独立尾段、播放器停止和世界实体移除分开记录。参考时钟不能证明真实实体已经销毁。</p>
          <article v-for="request in report.independentSkillRequests" :key="request.id" v-memo="[report]">
            <h4>{{ request.actionId }} · {{ request.instanceId || '等待创建' }}</h4>
            <p>创建时点 {{ format(request.timeMs / 1000) }} 秒；尾段完成 {{ request.lifecycle?.selectedProgramCompletedAtMs != null ? format(request.lifecycle.selectedProgramCompletedAtMs / 1000) + ' 秒' : '尚未完成' }}；播放器停止 {{ request.lifecycle?.playerStoppedAtMs != null ? format(request.lifecycle.playerStoppedAtMs / 1000) + ' 秒' : '尚未到达' }}。</p>
            <p v-if="request.lifecycle?.playerStopApplied">原生停止路径已在参考执行中接入：技能状态归零、播放器帧复位；实体移除条件已满足，仍待实体更新、移除策略与时点验收。</p>
            <p v-else>{{ request.instancePending ? '该实例尚未运行。' : '参考尾段已运行，播放器停止阈值可能尚未到达。' }}</p>
            <details><summary>实例来源、创建面板与生命周期记录</summary><pre>{{ JSON.stringify(request, null, 2) }}</pre></details>
          </article>
        </section>
        <h3>未处理项</h3><p>未选择指令与已选择但未处理的效果不同，不能由此直接计算完成度。</p>
        <details v-for="(entries,key) in report.unhandled" :key="key" v-memo="[report]"><summary>{{ labels[key] || key }}：{{ entries.length }}</summary><pre>{{ JSON.stringify(entries,null,2) }}</pre></details>
        <details v-if="report.interruptWindows?.length"><summary>打断输入窗口与后继执行状态</summary><pre v-memo="[report]">{{ JSON.stringify(report.interruptWindows,null,2) }}</pre></details>
        <details v-if="report.postCounterInputs?.length"><summary>爆发后输入与普攻起手来源</summary><pre v-memo="[report]">{{ JSON.stringify(report.postCounterInputs,null,2) }}</pre></details>
        <details><summary>未选择的指令</summary><pre v-memo="[report]">{{ JSON.stringify(report.instructionCoverage || [],null,2) }}</pre></details>
        </details>
        </template>
        <CnWorkbenchTooltip :theme="theme" />
      </section>
    </div>
  </Teleport>
</template>
<script setup>
import {computed,onMounted,ref,watch} from 'vue';
import {describeCnNativeProperty} from '../../data/cnBattlePropertyDisplay';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {CN_MARK_ELEMENT_NAMES,CN_MARK_LABELS as markNames} from '../../domain/cnCommonMarks';
import {CN_PET_JOINT_STRIKE_SLOT} from '../../domain/cnPetPlanning';
import {CN_LIVE_35102511_SOURCE_ID,CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../../simulation/compiler/cnSourceSnapshot';
import CnCritModeControl from './CnCritModeControl.vue';
import CnReportSummary from './CnReportSummary.vue';
import CnDamageDonutPanel from './CnDamageDonutPanel.vue';
import CnDamageCurve from './CnDamageCurve.vue';
import CnReportResourceCurves from './CnReportResourceCurves.vue';
import CnHitList from './CnHitList.vue';
import CnWorkbenchTooltip from './CnWorkbenchTooltip.vue';
const props=defineProps({
  report:{type:Object,required:true},
  reportRevision:{type:String,default:''},
  recomputed:{type:Boolean,default:false},
  recovered:{type:Boolean,default:false},
  inputOrigin:{type:String,default:'导入输入'},
  windowMs:{type:Number,default:null},
  theme:{type:String,default:'light'},
  critMode:{type:Number,default:undefined},
  critSeed:{type:[Number,String],default:undefined},
  critLocked:{type:Boolean,default:false},
  critLockedReason:{type:String,default:'沿用实录暴击态'},
  initialLens:{type:String,default:'attribution'},
  actors:{type:Array,default:()=>[]},
});
const emit=defineEmits(['close','open-replay-log','open-graph','update:windowMs','update:critMode','update:critSeed']);
const closeButton=ref(null);
onMounted(()=>{if(props.recovered)closeButton.value?.focus();});
const lens=ref(props.initialLens==='source'?'source':'attribution');
watch(()=>props.initialLens,next=>{lens.value=next==='source'?'source':'attribution';});
const effectiveCritMode=computed(()=>{
  if(props.critMode!==undefined&&[0,1,2].includes(Number(props.critMode)))return Number(props.critMode);
  const mode=props.report?.criticalConfiguration?.critMode??props.report?.damageAttribution?.critMode;
  if(mode==='none')return 0;
  if(mode==='seed')return 1;
  return 2;
});
const effectiveCritSeed=computed(()=>props.critSeed??props.report?.criticalConfiguration?.seed??props.report?.damageAttribution?.seed??12345);
function seekToMs(ms){
  const snaps=props.report?.snapshots??[];
  if(!snaps.length)return;
  const hpIdx=snaps.findIndex(s=>s.trackKey==='enemyHpDamage'&&s.timeMs>=ms);
  if(hpIdx>=0){cursor.value=hpIdx;return;}
  const idx=snaps.findIndex(s=>s.timeMs>=ms);
  cursor.value=idx>=0?idx:snaps.length-1;
}
const fixedBossMetrics=computed(()=>props.report.fixedBossMetrics);
const killScore=computed(()=>fixedBossMetrics.value?.multiBarKill??fixedBossMetrics.value?.singleBarKill);
const fixedDpsWindow=computed(()=>{
  const dps=fixedBossMetrics.value?.fixedWindowDps;
  const windows=props.report.metricsByBasis?.elapsed?.windows??dps?.windows;
  return windows?.find(row=>row.durationMs===props.windowMs)??windows?.find(row=>row.durationMs===dps?.defaultWindowMs);
});
const petContactsByInstance=computed(()=>{
  const pets=props.report.nativePets,byInstance=new Map();
  const contacts=[...(pets?.friendlyContacts??[]),...(pets?.friendlyDirectContacts??[])].sort((a,b)=>a.timeMs-b.timeMs);
  for(const contact of contacts){
    const rows=byInstance.get(contact.nativePetInstanceId)??[];
    rows.push(contact);
    byInstance.set(contact.nativePetInstanceId,rows);
  }
  return byInstance;
});
const petFormChangesByInstance=computed(()=>{
  const result=new Map();
  for(const event of props.report.nativePets?.formEvents??[]){
    if(!['native-pet-skill-form-selected','native-pet-skill-form-reset'].includes(event.kind))continue;
    const changes=result.get(event.nativePetInstanceId)??[];
    changes.push(event);
    result.set(event.nativePetInstanceId,changes);
  }
  return result;
});
const reportVersion=computed(()=>{
  const build=String(props.report?.identity?.dataBuild??props.report?.identity?.build??'');
  if(isCnLive35102511Build(build)||props.report?.identity?.sourceSnapshotId===CN_LIVE_35102511_SOURCE_ID)return '正式服';
  return build===CN_PUBLIC_BETA_BUILD?'公测':'三测';
});
const transferredShieldIds=computed(()=>new Set((props.report.effects?.layers??[])
  .filter(e=>e.kind==='native-source-player-shield-transfer'&&e.newShieldId).map(e=>e.newShieldId)));
const worldClockTargets=source=>{
  const camp=BigInt(source.campMask),mask=BigInt(source.entityMask),labels=[];
  if(camp&2n)labels.push('敌方单位');
  if(camp&4n){const types=[];if(mask&64n)types.push('召唤物');if(mask&1048576n)types.push('弹体');labels.push(`我方${types.join('／')||'单位'}`);}
  return labels.join('、')||'来源指定单位';
};
const cursor=ref(0),selected=computed(()=>props.report.snapshots[cursor.value]);
const settlementDetail=ref(null);
function showFirstLethal(){
  const lethal=killScore.value?.firstLethal;
  const snapshot=props.report.snapshots[lethal?.snapshotIndex];
  if(!snapshot||snapshot.hitKey!==lethal.hitKey||snapshot.trackKey!=='enemyHpDamage')return;
  if(lethal?.targetId&&snapshot.targetId&&snapshot.targetId!==lethal.targetId)return;
  cursor.value=lethal.snapshotIndex;
  settlementDetail.value?.focus({preventScroll:true});
  settlementDetail.value?.scrollIntoView({block:'start'});
}
const skillStopEvents=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-owner-after-skill-event'));
const loadoutStopEvents=computed(()=>(props.report.effects?.equipment??[]).filter(event=>event.eventType===6&&
  event.nativeSkillStopPolicy==='source-main-player-stop-reference'));
const layerControlRequests=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-layer-control')
  .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[])));
const layerControlActionName=event=>lifePresentation(props.report.mainSkillLifecycles?.find(life=>life.actionId===event.actionId)??
  {...props.report.actions?.find(action=>action.id===event.actionId),actionId:event.actionId}).standardName;
const layerControlResult=event=>event.applied?'已处理':event.reason==='condition'?'条件未满足':event.reason==='action-not-executed'?'动作未执行':'未应用';
const actorHpChecks=computed(()=>(props.report.effects?.layers??[]).filter(event=>
  ['native-owner-receive-damage-trigger','native-owner-hp-trigger','native-owner-time-trigger','native-counter-dispel'].includes(event.kind)));
const weakStateLabels={none:'普通',breaking:'击破恢复',ending:'击破结束期',
  'little-breaking':'小击破','little-ending':'小击破结束期'};
const summonTriggerCount=computed(()=>new Set((props.report.effects?.summonTriggers??[])
  .map(event=>`${event.instanceId}|${event.triggerElementId}|${event.causedByHitKey}`)).size);
const specialStackEvents=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-special-stack'));
const damagePropertyChecks=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-damage-property-condition'));
const ownerEventTriggers=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-owner-event-trigger'&&([6,12].includes(event.eventType)||event.listenerPolicy==='source-owner-element-event-main-skill-cast-reference')||event.kind==='native-deferred-receive-listener'&&event.receiverPolicy!=='source-player-native-entity-reference'||event.kind==='native-source-listener-dispel'||event.kind==='native-owner-time-trigger'&&event.policy==='source-owner-time-once-buff-reference'));
const damagePropertyConditionName=event=>{
  const id=event.calculationCondition?.elementId??event.conditionElementId,point=props.report.targetWeakBreak?.reference?.weakPointElement;
  return point?.elementId===id?`目标持有「${point.name}」时`:'目标持有指定状态时';
};
const accumulatedEvents=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-accumulated-consume'&&event.counted));
const sourceLightEvents=computed(()=>props.report.effects?.sourceLightHits??[]);
const passiveSkillRows=computed(()=>{
  const extraByKey=new Map((props.report.effects?.sourceDamageEvents??[]).filter(row=>row.triggerElementId!=null).map(row=>[row.hitKey,row]));
  const hp=(props.report.deltas??[]).filter(delta=>delta.trackKey==='enemyHpDamage');
  return (props.report.effects?.layers??[]).filter(event=>event.kind==='native-passive-skill-start').map(event=>{
    const hits=hp.filter(delta=>delta.actorId===event.actorId&&delta.hitKey.startsWith(`${event.id}:frame:`)&&!extraByKey.has(delta.hitKey)),keys=new Set(hits.map(hit=>hit.hitKey));
    const extra=hp.filter(delta=>keys.has(extraByKey.get(delta.hitKey)?.causedByHitKey));
    return {...event,hitCount:hits.length,hpDamage:hits.reduce((sum,hit)=>sum+hit.delta,0),extraHitCount:extra.length,extraHpDamage:extra.reduce((sum,hit)=>sum+hit.delta,0)};
  });
});
const ownAdmissionRejections=computed(()=>(props.report.effects?.elementFilters??[]).filter(event=>event.kind==='source-own-before-execute-rejected'));
const targetPropertyEvents=computed(()=>(props.report.effects?.targetElements??[]).filter(event=>event.kind==='target-property-apply'));
const petReturnContacts=computed(()=>{
  const firstByBullet=new Map();
  for(const contact of props.report.bulletSpatialConditions??[]){
    if(contact.policy==='source-pet-owner-capsule-probe'&&contact.passed&&!firstByBullet.has(contact.bulletInstanceId))
      firstByBullet.set(contact.bulletInstanceId,contact);
  }
  return [...firstByBullet.values()].sort((left,right)=>left.timeMs-right.timeMs);
});
const bulletRecipientFilters=computed(()=>[...(props.report.effects?.targetElements??[]),...(props.report.effects?.elementFilters??[])]
  .filter(event=>event.kind==='bullet-element-recipient-filter').sort((left,right)=>left.timeMs-right.timeMs));
const sphereCollisionRows=computed(()=>{
  const key=row=>`${row.bulletInstanceId}:${row.timeMs}`;
  const distances=new Map((props.report.bulletSpatialConditions??[]).filter(row=>row.type===2&&row.passed)
    .map(row=>[key(row),row.value]));
  return (props.report.bulletControllerContacts??[]).filter(row=>
    row.method==='stationary-sphere-sweep-reference'&&row.contacts?.length&&distances.has(key(row)))
    .map(row=>({...row,id:key(row),distance:distances.get(key(row))}));
});
const petFrozenRows=computed(()=>{
  const events=props.report.effects?.targetElements??[];
  const ends=new Map(events.filter(event=>event.kind==='target-frozen-end').map(event=>[event.controlEventId,event]));
  const attacks=new Map();
  for(const delta of props.report.deltas??[]){
    const controlId=delta.sourceIdentity?.sourceControlRelease?.controlEventId;
    if(controlId&&delta.trackKey==='enemyHpDamage')attacks.set(controlId,(attacks.get(controlId)??0)+1);
  }
  return events.filter(event=>event.kind==='target-control-reference'&&event.controlPreset==='frozen').map(start=>
    ({start,end:ends.get(start.id),attacks:attacks.get(start.id)??0}));
});
const targetTimeEnds=computed(()=>{
  const ids=new Set((props.report.effects?.targetTimeHits??[]).map(hit=>hit.triggerElementId));
  return (props.report.effects?.targetElements??[]).filter(event=>event.kind==='target-element-remove'&&ids.has(event.elementId));
});
const targetPropertyRows=computed(()=>{
  const latest=new Map(),rows=[];
  const events=(props.report.effects?.targetElements??[]).filter(event=>['target-property-apply','target-element-remove'].includes(event.kind))
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[]));
  for(const event of events){
    const key=event.effectId??`element:${event.elementId}`;
    if(event.kind==='target-property-apply'){latest.set(key,event);rows.push(event);continue;}
    if(event.kind!=='target-element-remove')continue;
    const prior=latest.get(key);if(!prior)continue;
    rows.push({...prior,...event,effectName:prior.effectName,properties:prior.properties,attributeId:prior.attributeId,propertyRemoval:true});latest.delete(key);
  }
  return rows;
});
const targetPropertyEndLabel=event=>{
  const reason=event.parentRemovalReason??event.reason;
  return reason==='source-lifetime'?'到期结束':reason==='cover-replaced'?'覆盖替换':'来源移除';
};
const propertyChanges=event=>(event.properties??[]).filter(property=>!property.ignored);
const inheritedEffects=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.kind==='native-source-element-inherited'));
const actionImmunityRows=computed(()=>(props.report.effects?.layers??[]).filter(event=>event.immunityTagIds?.length||event.immunityElementTypes?.length)
  .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[])));
const nativePropertyRows=computed(()=>{
  const events=[...(props.report.effects?.layers??[]),...(props.report.effects?.counterDispels??[])]
    .filter(event=>['native-property-layer-injection','native-counter-dispel','native-element-expiry','native-owned-property-remove','native-source-exit-property-clear','native-behavior-element-free'].includes(event.kind))
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[]));
  const labels=new Map(),rows=[],blocked=new Set();
  for(const event of events){
    const recipient=event.targetEntityId??event.actorId;
    if(event.kind==='native-property-layer-injection'){
      const key=`${recipient}|${event.elementId}`;
      if(event.blocked){if(blocked.has(key))continue;blocked.add(key);}
      rows.push(event);if(event.applied){labels.set(key,event.effectName);blocked.delete(key);}continue;
    }
    if(!event.applied)continue;
    const ids=event.kind==='native-counter-dispel'?event.elementIds??[]:[event.elementId],target=event.targetEntityId??event.actorId;
    for(const id of ids)blocked.delete(`${target}|${id}`);
    const names=ids.map(id=>labels.get(`${target}|${id}`)).filter(Boolean);
    for(const id of ids)labels.delete(`${target}|${id}`);
    if(names.length)rows.push({...event,propertyRemoval:true,effectName:`移除：${[...new Set(names)].join('；')}`});
  }
  return rows;
});
const boundLoadoutEffect=event=>event.modifiers?event:(props.report.effects?.loadoutLifecycle??[]).findLast(e=>
  e.effectId===event.effectId&&e.targetId===event.targetId&&['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(e.type));
const isSourceClearedPreload=event=>event.sourceIdentity?.nativeSourceClearFlags===74&&
  (!event.sourceIdentity.nativeLoadoutPolicy||event.sourceIdentity.sourceClearPolicy==='source-owner-clear-flags-reference');
const isLoadoutRecorder=event=>{
  const bound=boundLoadoutEffect(event),identity=bound?.sourceIdentity??event.sourceIdentity;
  return identity?.nativeLoadoutPolicy==='source-controlled-hero-shared-consume-reference'&&
    identity.elementLifetime?.sourceDurationMs===-1&&!(bound?.modifiers?.length);
};
const loadoutConditionTriggerCount=computed(()=>{
  const effects=props.report.effects??{},causes=new Set();
  for(const event of effects.loadoutLifecycle??[]){
    const source=event.sourceIdentity;
    if(!['EFFECT_APPLIED','EFFECT_REFRESHED'].includes(event.type))continue;
    const cause=source?.nativeLoadoutPolicy==='source-controlled-hero-shared-consume-reference'&&source.causedByConsumptionId?
      `consume:${source.causedByConsumptionId}`:source?.timeTrigger&&source.causedByHitKey?`hit:${source.causedByHitKey}`:
      source?.timeTrigger?.listenerId?`time:${source.timeTrigger.listenerId}:${source.timeTrigger.count}`:null;
    if(cause)causes.add(`${event.actorId}|${source.skillEntryId??source.setId}|${cause}`);
  }
  return (effects.equipment??[]).filter(event=>event.passed).length+causes.size;
});
const loadoutEffectLabel=event=>{
  const bound=boundLoadoutEffect(event),identity=bound?.sourceIdentity??event.sourceIdentity,
    ownerId=event.sourceActorId??event.actorId??bound?.actorId,
    refs=props.report.cultivationAttributes?.find(a=>a.actorId===ownerId)?.loadout?.effectReferences??[],
    origin=refs.find(r=>r.skillId===identity?.skillId&&r.level===identity?.skillLevel&&
      (identity?.skillEntryId==null||r.skillEntryId===identity.skillEntryId));
  const values=(bound?.activeStack?.modifiers??bound?.modifiers??[]).map(m=>describeCnNativeProperty({...m,
    calculateType:m.bucket==='dynamicPercent'?2:m.bucket==='dynamicForce'?0:1})+(m.scaleWithStacks?'／层':''));
  const activeSource=bound?.activeStack?.sourceActorId;
  return [origin?.displayName??event.effectName??'装备效果',...(isLoadoutRecorder(event)?['印记消耗记录器']:[]),...values,
    ...(activeSource&&activeSource!==ownerId?[`沿用${propertyRecipient({actorId:activeSource})}的数值`]:[])].join(' · ');
};
const propertyRecipient=event=>{
  const pet=props.report.nativePets?.instances?.find(row=>row.instanceId===(event.targetEntityId??event.actorId));
  if(pet)return pet.name;
  const item=(props.report.summonedItems??[]).find(item=>item.instanceId===(event.targetEntityId??event.actorId));
  if(item){const owner=props.report.nativePets?.instances?.find(pet=>pet.instanceId===item.origin?.nativePetInstanceId)?.name??
    props.report.playerSwitchState?.roster?.find(actor=>actor.actorId===item.actorId)?.displayName??
    props.report.passiveStartup?.find(startup=>startup.actorId===item.actorId)?.characterName;
    return owner?`${owner}的召唤物`:'召唤物';}
  const enemy=(props.report.summonedEnemies??[]).find(item=>item.instanceId===(event.targetEntityId??event.actorId));
  if(enemy){const owner=props.report.playerSwitchState?.roster?.find(actor=>actor.actorId===enemy.actorId)?.displayName;
    return owner?`${owner}的召唤物`:'召唤物';}
  if(event.targetKind==='enemy')return '敌方目标';
  const target=event.targetEntityId??event.actorId;
  return props.report.playerSwitchState?.roster?.find(actor=>actor.actorId===target)?.displayName??
    props.report.passiveStartup?.find(startup=>startup.actorId===target)?.characterName??
    (target===event.actorId?'角色':target);
};
watch(()=>props.report,()=>{cursor.value=0;});
const trackLabels={enemyHpDamage:'敌方生命结算',enemyToughnessDamage:'敌方韧性结算',selfEnergyChange:'角色能量结算',actorHpDamage:'角色生命结算'};
const gradeAttributeLabels={21:'通用增伤',53:'风增伤',59:'光增伤',229:'超限强度',231:'超限会心率'};
const markEventLabels={gain:'获得',consume:'消耗','consume-request':'消耗','refund-injection':'返还','decay-update':'衰减'};
const counterName=name=>String(name??'状态').replace(/^buff(?:资源|显示)\s*[-－]?/,'').split(/\s+pre_/)[0].trim();
const nativeMarkName=id=>({150:'火',250:'雷',350:'冰',450:'暗',550:'木',650:'地',750:'风',850:'水',950:'光'})[id]??'无';
const markHitLabels={consumed:'共同引爆','fire-dot':'灼烧周期','light-real':'光额外真伤','light-held':'光追加伤害','consumed-sp':'风印记回能'};
const markEvents=computed(()=>['wind','light','commonMarks'].flatMap(mark=>(props.report.effects?.[mark]??[])
  .filter(e=>Number.isFinite(e.before)&&Number.isFinite(e.after)&&e.before!==e.after)
  .map((e,index)=>({...e,key:`${mark}:${index}`,mark:markNames[mark==='commonMarks'?e.element:mark]??e.element})))
  .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath??[],b.sourceSequencePath??[])));
const loadoutEventLabels={EFFECT_APPLIED:'施加',EFFECT_REFRESHED:'刷新',EFFECT_EXPIRED:'到期',EFFECT_REMOVED:'移除',EFFECT_BLOCKED:'未覆盖'};
const hasLoadoutEvidence=computed(()=>!!(props.report.planningAdapter?.loadoutEffects||props.report.effects?.equipment?.length||
  props.report.effects?.loadoutLifecycle?.length||props.report.activeLoadoutEffects?.length||
  props.report.cultivationAttributes?.some(a=>a.loadout?.resolvedEffects?.length)));
const loadoutElementChecks=computed(()=>(props.report.effects?.equipment??[]).filter(e=>e.nativeElementEventId&&e.elementTypes?.includes(41)).map(e=>({
  ...e,id:`${e.eventId}:${e.actorId}:${e.skillId}:${e.trigger}`,
  sourceName:props.report.cultivationAttributes?.find(a=>a.actorId===e.actorId)?.loadout?.effectReferences?.find(r=>r.skillId===e.skillId)?.displayName??'装配效果',
  mark:markNames[CN_MARK_ELEMENT_NAMES[(e.elementTypes.find(t=>t>=31&&t<=39)??30)-30]]??'来源',
})));
// Show a source/text discrepancy; this does not add a dispatch condition.
const dreamBackgroundReference=computed(()=>loadoutElementChecks.value.some(e=>e.skillId===1901000&&e.passed&&e.holderOnField===false));
const loadoutOwnerChecks=computed(()=>(props.report.effects?.equipment??[]).flatMap(event=>(event.ownerElementChecks??[]).map((check,index)=>({
  ...check,id:`${event.id??event.eventId}:${event.skillId}:${event.trigger??''}:${check.elementId}:${index}`,actorId:event.actorId,timeMs:event.timeMs,actionId:event.actionId,
  eventType:event.eventType,hitKey:event.hitKey,damageSkillId:event.damageSkillId,
  stoppedSkillId:event.stoppedSkillId,stoppedSkillSlot:event.stoppedSkillSlot,triggerPassed:event.passed,
  sourceName:props.report.cultivationAttributes?.find(a=>a.actorId===event.actorId)?.loadout?.effectReferences?.find(r=>r.skillId===event.skillId)?.displayName??'装配效果',
  heldName:check.attributeId!=null?`${describeCnNativeProperty(check)}增益`:`${markNames[check.element]??`元素 ${check.elementId}`}印记`,
}))));
const loadoutOwnerPropertyChecks=computed(()=>loadoutOwnerChecks.value.some(check=>check.attributeId!=null));
const loadoutTargetChecks=computed(()=>(props.report.effects?.equipment??[]).flatMap(event=>(event.targetElementChecks??[]).map((check,index)=>({
  ...check,id:`${event.id??event.eventId}:${event.skillId}:${event.trigger}:${check.elementId}:${index}`,actorId:event.actorId,timeMs:event.timeMs,
  sourceName:props.report.cultivationAttributes?.find(actor=>actor.actorId===event.actorId)?.loadout?.effectReferences?.find(ref=>ref.skillId===event.skillId)?.displayName??'装配效果',
  name:(check.name?check.name.replace('属性overdrive','印记消耗窗口'):null)??
    (props.report.targetWeakBreak?.reference?.weakPointElement?.elementId===check.elementId?props.report.targetWeakBreak.reference.weakPointElement.name:null)??
    props.report.targetWeakBreak?.elementTransitions?.find(row=>row.elementId===check.elementId)?.name??
    props.report.effects?.targetElements?.find(row=>row.elementId===check.elementId&&row.effectName)?.effectName??`元素 ${check.elementId}`
}))));
const sourceInputLabels={1:'普攻',2:'重击',3:'战技',4:'星决',7:'闪避',11:'切人入场'};
const mainStopLabels={'configured-frame-count':'配置帧结束','source-input-interruption':'输入打断','source-player-switch-stop':'切人停止主技能','reference-observation-boundary':'观察窗口结束，未确认停止'};
function lifePresentation(life){
  const report=props.report,adapter=report.planningAdapter,presentations=adapter?.actionPresentations??{};
  const input=adapter?.actions?.find(action=>action.actionId===life.actionId);
  const semantic=report.triggeredSkillGroups?.find(group=>group.sourceActionIds.includes(life.actionId));
  const ownerInput=adapter?.actions?.find(action=>action.actionId===semantic?.actionId);
  const source=presentations[life.skillId]??presentations[input?.skillId]??presentations[ownerInput?.skillId];
  const release=report.teamSwitches?.releases?.find(release=>release.actionId===life.actionId);
  const normalInput=report.normalInputGestures?.some(input=>input.actionId===life.actionId||input.pressActionId===life.actionId);
  return {standardName:normalInput?'普攻输入':life.sourceControlOnly?'控制输入':release?(release.triggerPhase==='on-enter'?'入场星携':'退场星携'):source?.standardName??'动作',
    name:source?.name??adapter?.inputSkillNames?.[life.skillId]};
}
function lifeEndLabel(life){
  const completion=props.report.actionCompletions?.find(action=>action.actionId===life.actionId);
  if(completion?.completionKind==='source-control-ended')return '控制输入结束';
  if(completion?.completionKind==='source-charging-release')return '松手衔接';
  if(completion?.status==='charging-cancelled')return life.termination==='configured-frame-count'&&props.report.chargingInputs?.some(input=>
    input.actionId===life.actionId&&input.reason==='input-owner-not-controlling'&&input.requestedReleaseMs<life.stoppedAtMs)?'留场结束，松手取消':'蓄力取消';
  const completeGroup=completion?.status==='natural-end'&&props.report.triggeredSkillGroups?.some(group=>
    group.actionId===life.actionId&&group.sourceActionIds.includes(life.actionId));
  if(completion?.status==='complete-follow-through'||completeGroup){
    if(life.termination==='source-input-interruption')return '完整衔接';
    if(life.termination==='source-player-switch-stop')return completion.tailContinues?'切人，尾段保留':'切人，命中完整';
  }
  if(life.termination==='source-input-interruption'&&completion?.status!=='damage-interrupted')return '输入结束，伤害待确认';
  if(life.termination==='source-player-switch-stop')return completion?.status==='damage-interrupted'?'切人，伤害中断':'切人，伤害待确认';
  return mainStopLabels[life.termination]??life.termination;
}
const effectLabels={wind:'风印记',windRefundTriggers:'风印记返还触发与注入状态',light:'光印记',bond:'结缘',actorProperties:'角色属性',entryConditions:'入场定弦条件',sourceBuffs:'源Buff生命周期',sourceBuffAcquisitions:'获取元素',independentOwnInjections:'独立自身注入回执（非最终印记准入）',freeze:'冻结',layers:'元素层数与属性注入',counterTriggers:'阈值触发',counterDispels:'驱散',equipment:'装备',loadoutLifecycle:'装配Buff生命周期'};
const skillIndexRows=computed(()=>props.report.effects?.skillIndices?.filter(event=>event.slot!=null||event.applied&&Number.isInteger(event.index))??[]);
effectLabels.heroGradeElements='六弦初始效果与触发';effectLabels.heroGradeLifecycle='六弦会心生命周期';
effectLabels.skillIndices='技能形态';
effectLabels.freezeAdmissions='冻结条件检查';
effectLabels.consumePacks='印记检查、消费与分支';effectLabels.sourceDamageEvents='来源伤害执行';effectLabels.afterDamageTriggers='命中后触发';
effectLabels.commonMarks='通用印记';
effectLabels.counters='资源与状态层数';
effectLabels.independentAttributeSnapshots='独立实例创建时属性';
effectLabels.actorHealing='角色治疗与过量治疗';
function eventLabel(e) {
  if(e.kind==='native-layer-control')return `状态层数操作 · ${layerControlResult(e)}`;
  if(e.injectionKind&&typeof e.admitted==='boolean')return `${e.injectionKind==='own'?'自身':e.injectionKind==='bullet-target'?'弹体命中':'命中'}冻结条件${e.admitted?'通过':'不满足'}`;
  if(e.kind==='native-property-layer-injection')return `${e.effectName} · ${e.applied?'生效':'条件未满足'}`;
  if(e.admission)return e.applied?'条件切换生效':'条件切换未触发';
  if(e.sourcePolicy&&[15,34,35].includes(e.eventType))return `${({15:'切出前',34:'入场',35:'离场'})[e.eventType]}触发${e.passed?'生效':'未生效'}`;
  if(e.sourcePolicy&&e.eventType===5)return e.passed?'技能前条件通过':'技能前条件不满足';
  if(e.nativeSkillStopPolicy&&e.eventType===6)return e.passed?'技能结束条件通过':'技能结束条件不满足';
  if(e.sourcePolicy&&e.eventType===1)return e.passed?'伤害生成后条件通过':'伤害生成后条件不满足';
  if(e.operation==='reference-initialization')return '按来源声明预载';
  if(e.operation==='before-damage')return e.admitted?'扣血前刷新（后续伤害生效）':'触发条件未通过';
  if(e.consumed!=null)return `消耗 ${e.consumed} 层（${e.before} → ${e.after}）`;
  if(e.operation==='child-condition')return e.conditionValue?'条件通过':'条件未通过';
  if(e.accepted!=null)return `${e.kind==='enemy'?'目标':e.kind==='bullet'?'弹体':'角色'}冻结${e.accepted?'生效':'未生效'}`;
  return ({gain:'获得',apply:'应用',remove:'移除',expiry:'到期',end:'结束','apply-partial':'应用（部分效果已接入）','timer-sp':'计时回能','decay-update':'衰减更新'})[e.operation || e.kind] || '来源记录';
}
const nearbyEffects=computed(()=>Object.entries(props.report.effects??{}).flatMap(([group,items])=>items.flatMap((value,index)=>
  selected.value&&value.timeMs===selected.value.timeMs?[{key:`${group}:${index}`,group,value}]:[])));
const change=key=>{const before=selected.value?.before?.[key]?.currentValue,after=selected.value?.after?.[key]?.currentValue;
  return Number.isFinite(before)&&Number.isFinite(after)?after-before:null;};
const hasFormalResourceCurves=computed(()=>Boolean(props.report?.resourceCurves));
const hasMixedSelfEnergyActors=computed(()=>new Set((props.report?.snapshots??[])
  .filter(s=>Number.isFinite(s.after?.selfEnergy?.currentValue)&&s.actorId).map(s=>s.actorId)).size>1);
const metrics=[{key:'enemyHp',label:'敌方生命',color:'#60a5fa'},{key:'enemyToughness',label:'敌方韧性',color:'#fbbf24'},{key:'selfEnergy',label:'角色能量',color:'#4ade80'}];
const labels={actionEffects:'自身效果',programOperations:'程序操作',targetEffects:'目标效果',buffChildren:'Buff子效果',counterDispels:'驱散',bullets:'子弹'};
labels.gradeElements='定弦表现与未处理字段';
const end=computed(()=>Math.max(props.report.actions.reduce((n,a)=>Math.max(n,a.endMs||0),props.report.snapshots.reduce((n,s)=>Math.max(n,s.timeMs),1)),
  ...(props.report.targetWeakBreak?.transitions??[]).map(row=>row.timeMs),...(props.report.targetWeakBreak?.gaugeUpdates??[]).map(row=>row.timeMs)));
const x=t=>Math.max(0,Math.min(800,t/end.value*800));
const numberFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
const format=n=>Number.isFinite(n)?numberFormat.format(n):'—';
const coverage=id=>{const c=props.report.instructionCoverage?.find(c=>c.actionId===id);return c?.totalCount!=null?`${c.selectedCount} / ${c.totalCount}`:'未标注';};
function curve(key) {
  if(hasFormalResourceCurves.value)return '';
  if(key==='selfEnergy'&&hasMixedSelfEnergyActors.value)return '';
  const entries=props.report.snapshots.filter(s=>Number.isFinite(s.after?.[key]?.currentValue))
    .map(s=>({timeMs:s.timeMs,value:s.after[key].currentValue,before:s.before?.[key]?.currentValue,order:1}));
  if(key==='enemyToughness')entries.push(...(props.report.targetWeakBreak?.gaugeUpdates??[]).map(row=>({timeMs:row.timeMs,value:row.value,order:0})));
  entries.sort((a,b)=>a.timeMs-b.timeMs||a.order-b.order);
  if(!entries.length)return '';
  const initial=entries.find(row=>Number.isFinite(row.before))?.before??entries[0].value;
  const max=entries.reduce((n,s)=>Math.max(n,s.value),Math.max(1,initial)),y=n=>85-n/max*80;
  return `M 0 ${y(initial)} `+entries.map(s=>`H ${x(s.timeMs)} V ${y(s.value)}`).join(' ')+' H 800';
}
const curvePaths=computed(()=>Object.fromEntries(metrics.map(metric=>[metric.key,curve(metric.key)])));
</script>
<style scoped>
.cn-raw-replay-button {
  padding: 4px 9px;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-btn);
  background: var(--panel);
  color: var(--ink);
  font: inherit;
  cursor: pointer;
}
.cn-raw-replay-button:hover { color: var(--mark); }
.cn-raw-replay-button:focus-visible { outline: var(--focus-ring); }
.cn-report-header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px}
.cn-report-crit-bar{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:6px 10px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-card)}
.cn-report-crit-label{font-size:12px;color:var(--muted)}
.cn-report-layer2{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:12px;margin:12px 0;align-items:start}
.cn-report-donut-card{padding:12px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card)}
.cn-report-curves-col{display:flex;flex-direction:column;gap:10px;min-width:0}
.cn-evidence-collapse{margin-top:14px;padding:10px 12px;border:1px solid var(--line);border-radius:var(--r-card);background:var(--panel)}
.cn-evidence-collapse>summary{font-family:var(--f-display);font-size:14px;font-weight:600;color:var(--ink)}
.life-action-name{display:grid;gap:2px}.life-action-name small{font-size:11px;color:var(--muted)}
.report-table-scroll .weak-break-table,.report-table-scroll .enemy-shield-table,.report-table-scroll .ring-shoot-table{min-width:0}
.report-table-scroll{max-width:100%;overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--line-field) var(--panel)}.report-table-scroll table{min-width:620px}.report-table-scroll th,.report-table-scroll td{white-space:nowrap}
.report-table-scroll .projectile-contact-table{min-width:0;table-layout:fixed}
.projectile-contact-table th:first-child{width:27%}
.report-table-scroll .projectile-contact-table th,.report-table-scroll .projectile-contact-table td{white-space:normal;overflow-wrap:anywhere;padding:8px 6px}
.report-table-scroll .target-property-table{min-width:380px;table-layout:fixed}.target-property-table th:first-child,.target-property-table th:nth-child(2){width:80px}
.native-counter-table{table-layout:fixed}.native-counter-table th:first-child{width:20%}.native-counter-table th:last-child{width:35%}.native-counter-table td{overflow-wrap:anywhere}
.loadout-lifecycle-table th,.loadout-lifecycle-table td{padding:10px 6px}.loadout-lifecycle-table th:nth-child(3),.loadout-lifecycle-table td:nth-child(3){white-space:nowrap}
.player-switch-table th,.player-switch-table td{padding:10px 6px;overflow-wrap:anywhere}.player-switch-table th:nth-child(3),.player-switch-table td:nth-child(3),.player-switch-table td:nth-child(4){white-space:nowrap}.player-switch-table th:nth-child(4){min-width:2em}
.cn-report-overlay{position:fixed;inset:0;z-index:3000;background:var(--overlay-backdrop);display:grid;place-items:center;padding:24px}
.cn-report{width:min(100%,1120px);max-height:92vh;overflow:auto;background:var(--surface);color:var(--ink);border:1px solid var(--line-strong);border-radius:var(--r-dialog);padding:20px;font-family:var(--f-sans);font-variant-numeric:tabular-nums;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:var(--line-field) var(--panel)}
.cn-report::-webkit-scrollbar,.report-table-scroll::-webkit-scrollbar{width:8px;height:8px}
.cn-report::-webkit-scrollbar-track,.report-table-scroll::-webkit-scrollbar-track{background:var(--panel)}
.cn-report::-webkit-scrollbar-thumb,.report-table-scroll::-webkit-scrollbar-thumb{background:var(--line-field);border-radius:4px;border:1px solid var(--panel)}
.cn-report::-webkit-scrollbar-corner,.report-table-scroll::-webkit-scrollbar-corner{background:var(--panel)}
:global([data-theme='dark'] .cn-report),:global([data-theme='dark'] .cn-report .report-table-scroll){color-scheme:dark;scrollbar-color:var(--line-field) var(--panel)}
:global([data-theme='dark'] .cn-report::-webkit-scrollbar-track),:global([data-theme='dark'] .cn-report .report-table-scroll::-webkit-scrollbar-track){background:var(--panel)}
:global([data-theme='dark'] .cn-report::-webkit-scrollbar-thumb),:global([data-theme='dark'] .cn-report .report-table-scroll::-webkit-scrollbar-thumb){background:var(--line-field);border:1px solid var(--panel)}
:global([data-theme='dark'] .cn-report::-webkit-scrollbar-corner),:global([data-theme='dark'] .cn-report .report-table-scroll::-webkit-scrollbar-corner){background:var(--panel)}
.cn-report h2{margin:0;font-family:var(--f-display);color:var(--ink)}.cn-report p{color:var(--body);font-size:13px;margin:4px 0}.cn-report button{min-height:32px;padding:0 14px;background:var(--panel);color:var(--ink);border:1px solid var(--line-field);border-radius:var(--r-btn);cursor:pointer}
.cn-report button:focus-visible,.cn-report summary:focus-visible{outline:var(--focus-ring);outline-offset:2px}
.notice{padding:10px 12px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-card)}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.metrics div{padding:12px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card)}.metrics span,.metrics strong{display:block}.metrics strong{margin-top:6px;font-size:20px;color:var(--ink)}.chart{margin:12px 0}.chart svg{width:100%;height:90px;background:var(--surface);border:1px solid var(--line)}.chart span{font-size:12px;color:var(--muted)}.cursor input{width:100%}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);color:var(--ink)}thead th{background:var(--panel)}details{padding:10px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r-card);margin-top:8px}summary{cursor:pointer;color:var(--ink)}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-family:var(--f-mono);font-size:12px;color:var(--ink)}.cn-report h3{margin-top:18px;font-family:var(--f-display);color:var(--ink)}
@media(max-width:900px){.cn-report-layer2{grid-template-columns:1fr}}
</style>
