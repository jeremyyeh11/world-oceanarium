"""Run with python3 tests/webpTextures.test.py (Pillow required)."""
import importlib.util
import io
import json
from pathlib import Path
import struct
import unittest

from PIL import Image

spec = importlib.util.spec_from_file_location('webp', Path(__file__).resolve().parents[1] / 'scripts/convert-textures-webp.py')
webp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(webp)


def png(mode, alpha=None):
    image = Image.effect_noise((128, 96), 40).convert(mode)
    if alpha is not None:
        image.putalpha(alpha)
    out = io.BytesIO()
    image.save(out, 'PNG')
    return out.getvalue()


def glb(image):
    geometry = bytes(range(48))
    return webp.glb_png.encode_glb({
        'asset': {'version': '2.0'},
        'buffers': [{'byteLength': 48 + len(image)}],
        'bufferViews': [{'buffer': 0, 'byteOffset': 48, 'byteLength': len(image)},
                        {'buffer': 0, 'byteOffset': 0, 'byteLength': 48}],
        'images': [{'bufferView': 0, 'mimeType': 'image/png', 'name': 'skin'}],
        'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{}],
    }, geometry + image)


def read(data):
    size = struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:20 + size]), data[28 + size:]


class WebpTest(unittest.TestCase):
    def test_glb_keeps_geometry_and_points_at_webp(self):
        before = glb(png('RGB'))
        after = webp.convert_glb(before)
        document, binary = read(after)
        self.assertLess(len(after), len(before))
        self.assertEqual(document['textures'], [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}])
        self.assertEqual(document['images'][0], {'bufferView': 0, 'mimeType': 'image/webp', 'name': 'skin'})
        self.assertEqual(webp.glb_png.view_bytes(document, binary, 1), bytes(range(48)))
        with Image.open(io.BytesIO(webp.glb_png.view_bytes(document, binary, 0))) as image:
            self.assertEqual((image.format, image.size), ('WEBP', (128, 96)))
        self.assertEqual(webp.convert_glb(after), after, 'a second run changes nothing')

    def test_alpha_is_exact_and_opaque_alpha_is_dropped(self):
        gradient = Image.linear_gradient('L').resize((128, 96))
        with Image.open(io.BytesIO(webp.encode_webp(png('RGB', gradient)))) as image:
            self.assertEqual(image.convert('RGBA').getchannel('A').tobytes(), gradient.tobytes())
        with Image.open(io.BytesIO(webp.encode_webp(png('RGB', 255)))) as image:
            self.assertEqual(image.mode, 'RGB')

    def test_verify_rejects_changed_geometry(self):
        before = glb(png('RGB'))
        after = bytearray(webp.convert_glb(before))
        document, binary = read(bytes(after))
        after[len(after) - len(binary) + document['bufferViews'][1]['byteOffset']] ^= 1
        with self.assertRaisesRegex(ValueError, 'bufferView 1 changed'):
            webp.verify(before, bytes(after), {0: b''})


if __name__ == '__main__':
    unittest.main()
