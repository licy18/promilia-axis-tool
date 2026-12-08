"""生成无需服务器的本地动作检查页；草稿与生产模拟文件保持明确区分。"""
from __future__ import annotations

import json


def write_review(output, owners, controls, report):
    forms = {}
    for control in controls.values():
        for form in control['forms']:
            forms[form['id']] = {key: form[key] for key in ('id', 'controlSkillId', 'subSkillIndex', 'frameRate',
                'timelineLengths', 'inputWindows', 'transitions', 'issues', 'capabilities')}
            forms[form['id']]['source'] = control['source']
            forms[form['id']]['events'] = [{'id': e['id'], 'frame': e['frame'], 'endFrame': e['endFrame'],
                'kind': e['kind'], 'type': (e.get('scriptType') or {}).get('class', '未知组件'),
                'source': e['source'], 'timingStatus': e['timingStatus']} for e in form['events']]
    payload = {'report': report, 'forms': forms, 'owners': [{'key': o['key'], 'name': o['name'],
        'entries': [{'skillId': e['skillId'], 'name': e['name'], 'field': e['field'], 'scope': e['scope'],
                     'forms': e['candidateForms']} for e in o['entries']], 'graph': o['graph']} for o in owners]}
    encoded = json.dumps(payload, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c')
    (output / 'action-review.html').write_text(TEMPLATE.replace('__ACTION_DATA__', encoded), encoding='utf-8')


TEMPLATE = '''<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>客户端动作检查台</title>
<style>
:root{color-scheme:dark;font:14px/1.6 "Microsoft YaHei",system-ui;background:#10151d;color:#e2e8f0}
*{box-sizing:border-box}body{margin:0}header{padding:24px 30px;border-bottom:1px solid #303b4b}
h1{font-size:24px;margin:0 0 6px}h2{font-size:17px;margin:0 0 12px}p{margin:6px 0}.muted{color:#9eacbf}.notice{color:#efc57f}
main{display:grid;grid-template-columns:300px 1fr;min-height:80vh}aside{padding:24px;border-right:1px solid #303b4b}
section{padding:24px 30px;min-width:0}input,select,button{font:inherit;color:inherit;background:#1c2635;border:1px solid #405169;border-radius:5px;padding:8px}
select,input{width:100%}label{display:block;margin-bottom:14px}button{cursor:pointer}button:hover{background:#304565}button:disabled{opacity:.4;cursor:default}
.row{display:flex;gap:12px;align-items:end;margin:12px 0}.row label{flex:1;margin:0}.row button{white-space:nowrap}
.stats{display:flex;gap:24px;flex-wrap:wrap;margin-top:12px}.stats b{font-size:19px;color:#81bdff}
.box{border:1px solid #303b4b;border-radius:6px;padding:16px;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:13px}
td,th{text-align:left;padding:8px;border-bottom:1px solid #293343;overflow-wrap:anywhere}th{color:#a7bbd5}
.scroll{max-height:420px;overflow:auto}.draft{position:relative;height:52px;background:#151e2b;margin-bottom:8px;overflow:hidden}
.block{position:absolute;top:4px;height:42px;background:#264263;border-left:3px solid #6baaf0;padding:7px;white-space:nowrap;overflow:hidden;min-width:4px}
.pill{display:inline-block;background:#293343;padding:2px 8px;border-radius:4px;margin:2px}pre{white-space:pre-wrap;word-break:break-all;font-size:12px}
@media(max-width:900px){main{grid-template-columns:1fr}aside{border-right:0}section{padding:20px}}
</style>
<header><h1>客户端动作检查台</h1><p class="muted">按角色与奇波查看自动发现的技能、派生形态和源时间线。此页面可离线打开。</p>
<p class="notice">候选数据：源时间线长度尚未换算为动作占用，跳转条件与伤害尚未确认。这里导出的编排草稿不能直接用于生产模拟。</p><div class="stats" id="stats"></div></header>
<main><aside><label>检索名称或 ID<input id="search" placeholder="例如 101003"></label><label>来源记录<select id="owner" size="12"></select></label>
<label>入口声明<select id="entry"></select></label><label>形态候选<select id="form"></select></label><p class="muted" id="scope"></p>
<div class="box"><h2>引用与条件</h2><div id="graph"></div></div></aside>
<section><div class="box"><h2 id="title">选择动作</h2><p id="details" class="muted"></p><div class="row"><label>源时间线分支<select id="length"></select></label>
<label>草稿开始时间（秒）<input id="start" type="number" value="0" min="0" step="0.001"></label><button id="add">加入编排草稿</button></div><div id="issues" class="notice"></div></div>
<div class="box"><h2>源事件</h2><div class="scroll"><table><thead><tr><th>帧区间</th><th>事件类型</th><th>组件</th><th>来源</th></tr></thead><tbody id="events"></tbody></table></div></div>
<div class="box"><h2>输入窗口和派生跳转</h2><div class="scroll"><table><thead><tr><th>帧区间</th><th>目标/允许输入</th><th>状态</th></tr></thead><tbody id="windows"></tbody></table></div></div>
<div class="box"><div class="row"><h2 style="flex:1">编排草稿</h2><button id="clear">清空</button><button id="download">导出草稿 JSON</button></div>
<p class="muted">横条使用选定的源时间线长度。可以重叠编排，尚未检查实际施放条件、取消和资源。</p><div id="draft"></div><pre id="draft-summary"></pre></div>
</section></main><script type="application/json" id="data">__ACTION_DATA__</script>
<script>
const data=JSON.parse(document.getElementById('data').textContent);const $=id=>document.getElementById(id);let drafts=[];
const option=(value,text)=>{const o=document.createElement('option');o.value=value;o.textContent=text;return o};
const currentOwner=()=>data.owners.find(o=>o.key===$('owner').value);
const currentForm=()=>data.forms[$('form').value];
const cell=(row,text)=>{const c=document.createElement('td');c.textContent=text;row.append(c);return c};
const row=(parent,values)=>{const r=document.createElement('tr');values.forEach(v=>cell(r,v));$(parent).append(r)};
for(const [label,value] of [['来源记录',data.owners.length],['形态候选',data.report.forms],['源事件',data.report.events],['共用组件类型',data.report.mechanismTypes]]){
const p=document.createElement('span');const b=document.createElement('b');b.textContent=value;p.append(b,' '+label);$('stats').append(p)}
function owners(){const old=$('owner').value;const q=$('search').value.trim().toLowerCase();$('owner').replaceChildren();for(const o of data.owners){if((o.key+' '+(o.name||'')).toLowerCase().includes(q))$('owner').append(option(o.key,(o.name||'未命名')+' · '+o.key))}if([...$('owner').options].some(o=>o.value===old))$('owner').value=old;else $('owner').selectedIndex=0;entries()}
function entries(){const o=currentOwner();$('entry').replaceChildren();if(o)o.entries.forEach((e,i)=>$('entry').append(option(i,(e.name||e.skillId)+' · '+e.field)));forms();$('graph').textContent=o?o.graph.conditionalReachableForms.length+' 个条件可达候选，'+o.graph.cycles.length+' 条回边，'+o.graph.missingControls.length+' 个控制缺口。':''}
function forms(){const o=currentOwner(),e=o?.entries[Number($('entry').value)];$('form').replaceChildren();for(const id of e?.forms||[])$('form').append(option(id,id));$('scope').textContent=e?'来源范围：'+e.scope+'。表中存在不代表公开可玩；多形态尚需确认选择条件。':'';show()}
function show(){const f=currentForm();$('length').replaceChildren();$('events').replaceChildren();$('windows').replaceChildren();$('title').textContent=f?'形态 '+f.id:'当前入口没有控制资源';$('details').textContent=f?f.frameRate+' fps · '+f.events.length+' 个源事件 · 实际动作占用和伤害未知':'';
for(const [i,l] of (f?.timelineLengths||[]).entries())$('length').append(option(i,'key '+l.key+' · '+l.frameCount+' 帧'));
$('add').disabled=!f?.capabilities.draftTimeline;$('issues').textContent=f?.issues.map(x=>x.code).join(' / ')||'';
for(const e of f?.events||[])row('events',[e.frame+'–'+e.endFrame,e.kind,e.type,e.source.object]);
for(const w of f?.inputWindows||[])row('windows',[w.startFrame+'–'+w.endFrame,Object.entries(w.allows).filter(([k,v])=>v).map(([k])=>k).join(', '),'原始 bridge='+w.bridge+'，type='+w.type]);
for(const e of f?.transitions||[])row('windows',[e.startFrame==null?'动态触发':e.startFrame+'–'+e.endFrame,e.targetControlSkillId+':'+e.targetSubSkillIndex,'条件跳转候选']);}
function renderDraft(){const extent=Math.max(1,...drafts.map(d=>d.startSeconds+d.durationSeconds));$('draft').replaceChildren();for(const d of drafts){const lane=document.createElement('div');lane.className='draft';const b=document.createElement('div');b.className='block';b.style.left=(d.startSeconds/extent*100)+'%';b.style.width=(d.durationSeconds/extent*100)+'%';b.textContent=d.owner+' · '+d.form+' · '+d.startSeconds.toFixed(3)+'s';lane.append(b);$('draft').append(lane)}$('draft-summary').textContent=drafts.length+' 条草稿，范围 '+extent.toFixed(3)+' 秒；simulationReady=false。'}
$('search').addEventListener('input',owners);$('owner').addEventListener('change',entries);$('entry').addEventListener('change',forms);$('form').addEventListener('change',show);
$('add').addEventListener('click',()=>{const f=currentForm(),start=Number($('start').value),length=f?.timelineLengths[Number($('length').value)];if(!f||!length||!Number.isFinite(start)||start<0)return;const duration=length.frameCount/f.frameRate;drafts.push({owner:currentOwner().key,form:f.id,startSeconds:start,durationSeconds:duration,sourceTimelineKey:length.key,sourceFrames:length.frameCount,frameRate:f.frameRate,source:f.source,simulationReady:false});$('start').value=(start+duration).toFixed(6);renderDraft()});
$('clear').addEventListener('click',()=>{drafts=[];$('start').value=0;renderDraft()});
$('download').addEventListener('click',()=>{const doc={kind:'azpr-client-action-draft',schemaVersion:1,simulationReady:false,timing:'selected-source-timeline-length',actions:drafts};const a=document.createElement('a');const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.href=url;a.download='client-action-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
owners();renderDraft();
</script></html>'''
