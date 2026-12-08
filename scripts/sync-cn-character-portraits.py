"""从当前客户端同步原生头像；没有独立头像纹理时使用明确的文字占位。"""
from pathlib import Path
import hashlib
import html
import json
import shutil
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,'C:/Codex/AzPr Extractor/scripts')
from azpr_compact_manifest import parse_manifest
from export_unity_resources import configure_unitypy
import UnityPy

def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))

def main():
    roster=read('src/data/cnPlayablePlanningRoster.json')
    clothing=read('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/hero_clothing.json')['rows']
    manifest=parse_manifest(Path('C:/AP/AzurPromilia/AzurPromilia_Game/AzurPromilia_Data/StreamingAssets/.res/default_package'),resolve_terms=('_ui_',))
    if manifest.package_version!=roster['packageBuilds']['default_package']:raise ValueError('当前头像包与规划来源不匹配')
    configure_unitypy()
    output=Path('public/assets/characters');output.mkdir(parents=True,exist_ok=True)
    backup=Path('work/cn-all-characters/portrait-backup');backup.mkdir(parents=True,exist_ok=True)
    stage=Path('work/cn-all-characters/current-portraits');stage.mkdir(parents=True,exist_ok=True)
    records=[];icons={}
    for hero in roster['characters']:
        character=hero['characterId'];rows=[row for row in clothing if row['hero']==character and row['order']==1]
        if len(rows)!=1:raise ValueError(f'默认外观来源不唯一：{character}')
        paths=rows[0]['avatarTexture'].split(',');heads=[name for name in paths if '/HeroHeadBig/' in name]
        if len(heads)!=1:raise ValueError(f'头像引用来源不唯一：{character}')
        stem=Path(heads[0]).stem
        candidates=[index for index,name in enumerate(manifest.bundle_names) if name.endswith('_'+stem.lower()) and '_ui_icon_heroheadbig_' in name]
        row={'characterId':character,'clothingId':rows[0]['clothingid'],'avatarPath':heads[0],'candidateCount':len(candidates)}
        if len(candidates)==1:
            index=candidates[0];raw=manifest.bundle_bytes(index);environment=UnityPy.load(raw)
            textures=[obj.read() for obj in environment.objects if obj.type.name=='Texture2D']
            textures=[texture for texture in textures if texture.m_Name==stem]
            if len(textures)!=1:raise ValueError(f'头像纹理对象不唯一：{character}')
            texture=textures[0];image=texture.image;filename=stage/f'{character}.png';image.save(filename)
            destination=output/filename.name
            if destination.exists() and not (backup/destination.name).exists():shutil.copy2(destination,backup/destination.name)
            shutil.copy2(filename,destination)
            icons[str(character)]=f'/assets/characters/{character}.png'
            row.update(kind='current-client-head-texture',bundleName=manifest.bundle_name(index),bundleSha256=hashlib.sha256(raw).hexdigest(),
                textureName=texture.m_Name,width=image.width,height=image.height,output=str(destination),sha256=hashlib.sha256(destination.read_bytes()).hexdigest())
        else:
            # An unresolved direct portrait is not replaced by a different
            # character or silently copied from an older regional client.
            destination=output/f'{character}.svg';label=html.escape(hero['name'])
            destination.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><title>{label} · 当前预览暂无头像</title><rect width="96" height="96" rx="12" fill="#213239"/><text x="48" y="64" text-anchor="middle" fill="#d5eee9" font-size="48" font-family="Microsoft YaHei,sans-serif">{html.escape(hero["name"][0])}</text></svg>\n',encoding='utf-8')
            icons[str(character)]=f'/assets/characters/{character}.svg'
            row.update(kind='text-placeholder',reason='direct-head-texture-unresolved; atlas-or-runtime-portrait-not-verified',output=str(destination))
        records.append(row);print(json.dumps(row,ensure_ascii=False),flush=True)
    Path('src/data/cnCharacterPortraits.json').write_text(json.dumps({'sourceSnapshotId':roster['sourceSnapshotId'],'icons':icons},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    Path('work/cn-all-characters/current-portrait-export.json').write_text(json.dumps({'sourceSnapshotId':roster['sourceSnapshotId'],
        'packageVersion':manifest.package_version,'manifest':str(manifest.manifest_path),'records':records},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8');main()
