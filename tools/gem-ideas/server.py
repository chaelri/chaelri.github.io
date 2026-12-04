#!/usr/bin/env python3
"""Local-only Gem Arena idea writer; data lives outside the repository."""
import base64
import json
import mimetypes
import os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DATA = Path.home() / 'Gem Arena Ideas'
DATA.mkdir(exist_ok=True)
IMAGES = DATA / 'images'
IMAGES.mkdir(exist_ok=True)
DOC = DATA / 'ideas.json'

class Handler(BaseHTTPRequestHandler):
    def send(self, code, body, kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/ideas':
            self.send(200, DOC.read_bytes() if DOC.exists() else b'{"items":[]}')
        elif path.startswith('/images/'):
            image = IMAGES / Path(path).name
            if image.is_file(): self.send(200, image.read_bytes(), mimetypes.guess_type(image.name)[0] or 'application/octet-stream')
            else: self.send(404, b'Not found', 'text/plain')
        elif path in ('/', '/index.html'):
            self.send(200, (ROOT / 'index.html').read_bytes(), 'text/html; charset=utf-8')
        else: self.send(404, b'Not found', 'text/plain')

    def do_POST(self):
        if self.headers.get('Origin') not in (None, 'http://127.0.0.1:18876', 'http://localhost:18876'):
            return self.send(403, b'Forbidden', 'text/plain')
        try:
            size = int(self.headers.get('Content-Length', 0))
            if size > 40_000_000: raise ValueError('File is too large (40 MB limit)')
            data = json.loads(self.rfile.read(size))
            if self.path == '/api/ideas':
                if not isinstance(data.get('items'), list): raise ValueError('Invalid ideas')
                tmp = DOC.with_suffix('.tmp')
                tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
                os.replace(tmp, DOC)
                self.send(200, b'{"ok":true}')
            elif self.path == '/api/image':
                import uuid
                mime, encoded = data['image'].split(',', 1)
                types = {'data:image/png;base64': '.png', 'data:image/jpeg;base64': '.jpg', 'data:image/webp;base64': '.webp'}
                if mime not in types: raise ValueError('Use a PNG, JPEG or WebP image')
                raw = base64.b64decode(encoded, validate=True)
                name = uuid.uuid4().hex + types[mime]
                (IMAGES / name).write_bytes(raw)
                self.send(200, json.dumps({'url': '/images/' + name}).encode())
            else: self.send(404, b'Not found', 'text/plain')
        except (ValueError, KeyError, TypeError, json.JSONDecodeError) as e:
            self.send(400, json.dumps({'error': str(e)}).encode())
        except OSError as e:
            self.send(500, json.dumps({'error': str(e)}).encode())

if __name__ == '__main__':
    print(f'Gem Arena Ideas: http://127.0.0.1:18876\nSaved in: {DATA}', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 18876), Handler).serve_forever()
