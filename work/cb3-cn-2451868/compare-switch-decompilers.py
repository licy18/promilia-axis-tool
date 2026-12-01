"""Preserve primary output and compare a Java fallback on current Lua chunks."""
import json,re,subprocess
from pathlib import Path
root=Path(__file__).resolve().parent
output=root/'switch-business/JavaFallback'
output.mkdir(exist_ok=False)
java=Path('C:/Codex/AzPr Extractor/tools/jre/bin/java.exe')
jar=Path('C:/Codex/AzPr Extractor/tools/unluac.jar')
rows=[]
pattern=re.compile(r'\blocal\s+(r\d+_\d+)\s*\n\s*\1\s*\(')
for bytecode in sorted((root/'switch-business/Lua').glob('*.luac')):
    primary=bytecode.with_suffix('.lua')
    result=subprocess.run([str(java),'-jar',str(jar),str(bytecode)],capture_output=True,timeout=10,check=False,
        creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if result.returncode!=0:raise ValueError('Java fallback failed: '+result.stderr.decode('utf-8',errors='replace')[:300])
    text=result.stdout.decode('utf-8')
    target=output/primary.name
    target.write_text(text,encoding='utf-8')
    primary_text=primary.read_text(encoding='utf-8')
    rows.append({'bytecode':str(bytecode),'primary':str(primary),'fallback':str(target),
        'primaryExitWasZero':True,'primaryImmediateUninitializedCalls':len(pattern.findall(primary_text)),
        'fallbackImmediateUninitializedCalls':len(pattern.findall(text)),
        'fallbackContainsSwitchFormationMainControlIndex':'SwitchFormationMainControlIndex' in text,
        'wholeScriptSemanticAcceptance':False})
(output/'report.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps([{key:value for key,value in row.items() if key not in ['bytecode','primary','fallback']} for row in rows]))
