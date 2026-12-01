"""Rebuild native skill text without re-exporting unchanged binary tables."""
import argparse
from pathlib import Path
from client.skill_text import compile_skill_texts, add_cn_display_previews
from client.semantic import write_json

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--snapshot',type=Path,required=True)
    ap.add_argument('--language',default='chs')
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--preview-cn-0306',action='store_true',help='explicit current CN Lua display adapter')
    args = ap.parse_args()
    result = compile_skill_texts(args.snapshot,args.language)
    if args.preview_cn_0306:
        result = add_cn_display_previews(result)
    write_json(args.out,result)
    print({'rows':result['rowCount'],'issues':len(result['issues']),'runtimeReady':False})
