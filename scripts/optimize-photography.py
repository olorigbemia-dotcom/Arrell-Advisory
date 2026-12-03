"""Recreate the documented local photo variants with Pillow (WebP and AVIF support).

Usage: python scripts/optimize-photography.py --originals-dir /path/to/originals
Download each stock source's documented downloadUrl to <asset-id>.jpg there first.
Existing first-party photos are read from their unchanged sourcePath in this repo.
This script does not fetch photographs or change HTML.
"""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageOps

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--originals-dir',required=True,type=Path)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
manifest_path=root/'docs'/'photography-manifest.json'
manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
output=root/'img'/'photography'
output.mkdir(exist_ok=True)
for asset in manifest['assets']:
    original=root/asset['sourcePath'] if asset.get('sourcePath') else args.originals_dir/(asset['id']+'.jpg')
    digest=hashlib.sha256(original.read_bytes()).hexdigest()
    if asset.get('sourceSha256') and asset['sourceSha256']!=digest:
        raise ValueError('Source changed; review provenance before replacing '+asset['id'])
    asset['sourceSha256']=digest
    image=ImageOps.exif_transpose(Image.open(original)).convert('RGB')
    asset['originalDimensions']=list(image.size)
    if asset.get('cropBox'):
        image=image.crop(tuple(asset['cropBox']))
    asset['variants']=[]
    modes=[('desktop',16/9,[960,1440,1920]),('mobile',4/5,[480,800])] if asset['kind']=='hero' else [('card',3/2,[480,800,min(1200,image.width)])]
    for crop,ratio,widths in modes:
        for width in sorted(set(widths)):
            height=round(width/ratio)
            # ImageOps.fit creates one reviewed crop per context, then scales it.
            # This processing uses no image generation or generative fill.
            variant=ImageOps.fit(image,(width,height),Image.Resampling.LANCZOS,centering=tuple(asset['focalPoint']))
            for format,quality in [('webp',80),('avif',55)]:
                target=output/f"{asset['id']}-{crop}-{width}.{format}"
                if format=='webp':
                    variant.save(target,format='WEBP',quality=quality,method=6)
                else:
                    variant.save(target,format='AVIF',quality=quality,speed=6)
                asset['variants'].append(dict(path=target.relative_to(root).as_posix(),width=width,height=height,
                                              bytes=target.stat().st_size,format=format,crop=crop))
    print(asset['id'],sum(v['bytes'] for v in asset['variants']),flush=True)
manifest_path.write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
