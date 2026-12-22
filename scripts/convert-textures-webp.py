#!/usr/bin/env python3
"""Re-encode shipped PNG textures as WebP (quality 95): inside the GLBs, and the Atlas tiles.

Run on a new or changed model before committing it (docs/new-species-checklist.md):
  python scripts/convert-textures-webp.py public/models/fish/<slug>/<slug>.glb
  python scripts/convert-textures-webp.py public/atlas/<slug>-thumbnail.png
With no paths it converts every GLB in public/models and every PNG in public/atlas.

Same pixel size, no resizing. Alpha is kept exactly (a fully opaque alpha channel is
dropped). JPEG and WebP images are left alone: encoding them again only loses quality.
A PNG stays when WebP would not save at least 20%. Geometry, animation and material data
are copied byte for byte and checked. An Atlas PNG is replaced by a .webp beside it.
Needs Pillow.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import struct

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('glb_png', Path(__file__).with_name('optimize-glb-pngs.py'))
glb_png = importlib.util.module_from_spec(spec)
spec.loader.exec_module(glb_png)
require = glb_png.require

QUALITY = 95
MIN_SAVING = 0.2
WEBP = 'EXT_texture_webp'


def encode_webp(png):
    """WebP bytes for a PNG, or None when it is not worth replacing."""
    with Image.open(io.BytesIO(png)) as source:
        require(source.mode in ('RGB', 'RGBA', 'P', 'L', 'LA'), f'Unsupported PNG mode {source.mode}')
        has_alpha = source.mode in ('RGBA', 'LA') or 'transparency' in source.info
        image = source.convert('RGBA' if has_alpha else 'RGB')
        icc = source.info.get('icc_profile')
    if has_alpha and image.getchannel('A').getextrema()[0] == 255:
        image = image.convert('RGB')
    out = io.BytesIO()
    options = {'icc_profile': icc} if icc else {}
    # `exact` keeps the colour under clear texels, which bilinear filtering samples at cut edges.
    image.save(out, 'WEBP', quality=QUALITY, alpha_quality=100, method=6, exact=True, **options)
    encoded = out.getvalue()
    with Image.open(io.BytesIO(encoded)) as check:
        require(check.size == image.size, 'WebP size changed')
        if image.mode == 'RGBA':
            require(check.convert('RGBA').getchannel('A').tobytes() == image.getchannel('A').tobytes(), 'Alpha changed')
    return encoded if len(encoded) <= len(png) * (1 - MIN_SAVING) else None


def convert_glb(data):
    size = struct.unpack_from('<I', data, 12)[0]
    images = json.loads(data[20:20 + size]).get('images', [])
    if not any(image.get('mimeType') == 'image/png' for image in images):
        return data
    document, binary = glb_png.parse_glb(data)
    replaced = {}
    for index, image in enumerate(document['images']):
        if image.get('mimeType') == 'image/png' and 'bufferView' in image:
            encoded = encode_webp(glb_png.view_bytes(document, binary, image['bufferView']))
            if encoded:
                replaced[index] = encoded
    if not replaced:
        return data
    result = copy.deepcopy(document)
    views = {}
    for index, encoded in replaced.items():
        view = document['images'][index]['bufferView']
        users = [i for i, image in enumerate(document['images']) if image.get('bufferView') == view]
        require(users == [index], 'Image bufferView is shared')
        views[view] = encoded
        result['images'][index]['mimeType'] = 'image/webp'
    for texture in result.get('textures', []):
        if texture.get('source') in replaced:
            texture['extensions'] = {WEBP: {'source': texture.pop('source')}}
    for key in ('extensionsUsed', 'extensionsRequired'):
        result[key] = [WEBP]
    parts, cursor = [], 0
    for index, view in enumerate(result['bufferViews']):
        content = views.get(index) or glb_png.view_bytes(document, binary, index)
        padding = -cursor % 4
        parts += [b'\0' * padding, content]
        cursor += padding
        view['byteOffset'], view['byteLength'] = cursor, len(content)
        cursor += len(content)
    result['buffers'][0]['byteLength'] = cursor
    converted = glb_png.encode_glb(result, b''.join(parts))
    verify(data, converted, replaced)
    return converted


def verify(before, after, replaced):
    """Everything except the replaced images must be the same bytes and the same JSON."""
    old, old_bin = glb_png.parse_glb(before)
    size = struct.unpack_from('<I', after, 12)[0]
    new = json.loads(after[20:20 + size])
    new_bin = after[28 + size:]
    image_views = {old['images'][index]['bufferView'] for index in replaced}
    for index in range(len(old['bufferViews'])):
        if index not in image_views:
            require(glb_png.view_bytes(old, old_bin, index) == glb_png.view_bytes(new, new_bin, index),
                    f'bufferView {index} changed')
    for texture in new.get('textures', []):
        source = texture.get('extensions', {}).get(WEBP, {}).get('source')
        if source is not None:
            del texture['extensions']
            texture['source'] = source
    for index in replaced:
        new['images'][index]['mimeType'] = 'image/png'
    for document in (old, new):
        document.pop('extensionsUsed', None)
        document.pop('extensionsRequired', None)
        document['buffers'][0].pop('byteLength')
        for index, view in enumerate(document['bufferViews']):
            view.pop('byteOffset', None)
            if index in image_views:
                view.pop('byteLength')
    require(json.dumps(old, sort_keys=True) == json.dumps(new, sort_keys=True), 'GLB semantics changed')


def convert_file(path):
    before = path.read_bytes()
    if path.suffix == '.glb':
        after = convert_glb(before)
        if after != before:
            path.write_bytes(after)
    else:
        after = encode_webp(before) or before
        if after != before:
            path.with_suffix('.webp').write_bytes(after)
            path.unlink()
    return path, len(before), len(after)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('paths', nargs='*', type=Path)
    args = parser.parse_args()
    paths = args.paths or [*sorted((ROOT / 'public/models').rglob('*.glb')), *sorted((ROOT / 'public/atlas').glob('*.png'))]
    for path in paths:
        require(path.suffix in ('.glb', '.png'), f'Expected a .glb or .png: {path}')
    saved = 0
    with ProcessPoolExecutor(min(8, os.cpu_count() or 1)) as pool:
        for path, before, after in pool.map(convert_file, paths):
            saved += before - after
            if before != after:
                print(f'{path.name}: {before // 1000} KB -> {after // 1000} KB')
    print(f'Saved {saved / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
