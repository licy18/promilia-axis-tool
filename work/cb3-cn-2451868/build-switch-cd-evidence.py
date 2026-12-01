"""Capture the current native switch-state cooldown opening without binding it as a full switch."""
import json, struct
from pathlib import Path
import pefile

root=Path(__file__).resolve().parents[2]
binary=Path('C:/AP/AzurPromilia/AzurPromilia_Game/GameAssembly.dll')
pe=pefile.PE(str(binary),fast_load=True)
assembly=root/'work/visual-continuation/grade-six-switch-cd-flag-setter-switch-cd-open-20261017.asm.txt'
text=assembly.read_text(encoding='utf-8')
for required in ['0184d891: cmp al, dil','0184d894: je 0x18184d84b','0184d8ba: movd xmm1, dword ptr [rax + 0x158]',
                 '0184d8cb: mulss xmm1, dword ptr [rip + 0xb3005b1]','0184d8d3: call 0x1818414d0']:
    if required not in text:raise ValueError('Switch CD source branch changed: '+required)
constant_rva=0x184d8d3+0xb3005b1
factor=struct.unpack('<f',pe.get_data(constant_rva,4))[0]
config=json.loads((root/'work/visual-continuation/switch-config-current-20261017.json').read_text(encoding='utf-8'))
rows=[o for o in config['objects'] if o['logicalName']=='d_assets_resourcesassets_config_battle_ast_globalbattleconfig']
if len(rows)!=1:raise ValueError('Switch config source ambiguous')
milliseconds=rows[0]['data']['switchStateTime']
if not isinstance(milliseconds,int) or milliseconds<=0 or abs(factor-.001)>1e-9:raise ValueError('Switch CD unit unbound')
seconds=struct.unpack('<f',struct.pack('<f',milliseconds*factor))[0]
callers=json.loads((root/'work/visual-continuation/switch-set-cd-flag-callers-20261017.json').read_text(encoding='utf-8'))
opened=[{'callRva':c['callRva'],'unwindStart':c['unwindStart']} for c in callers['callers']
        if any(': mov dl, 1' in s for s in c['context'])]
evidence={'binary':str(binary),'packageBuild':config['packageBuild'],'method':'PlayerData.SetIsInSwitchStateCD',
  'rva':'0x184d7e0','nativeRange':[hex(0x184d7e0),hex(0x184da6b)],
  'condition':'only when flag changes false to true','runtimeType':'BattleConfigData','field':'switchStateTime',
  'fieldOffset':'0x158','configValueMs':milliseconds,'factorRva':hex(constant_rva),'factorFloat32':factor,
  'cooldownSecondsFloat32':seconds,'playerDataFlagOffset':'0x3d0','playerDataRemainingOffset':'0x3e4',
  'openedBy':opened,'runtimeBound':False,'formationSwitchDeadlineBound':False,'energyConsumptionBound':False,
  'scope':'仅证明切人状态CD开启及计时来源；普通切人资格、formationSwitchCD截止时间、资源消费与入离场流程尚未闭合',
  'source':[str(assembly.relative_to(root)),'work/visual-continuation/switch-config-current-20261017.json',
            'work/visual-continuation/switch-cd-open-probes-20261017.log','work/visual-continuation/switch-set-cd-flag-callers-20261017.json']}
out=root/'work/visual-continuation/switch-cd-opening-evidence-245-20261017.json'
out.write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'output':str(out),'configValueMs':milliseconds,'seconds':seconds,'openingCallers':len(opened)},ensure_ascii=False))
