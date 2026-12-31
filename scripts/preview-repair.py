#!/usr/bin/env python3
"""Serve the local site and validate test quotes without storing or emailing them."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

PUBLIC = Path(__file__).resolve().parents[1] / 'frontend' / 'public'


class Preview(SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path != '/' or self.headers.get_content_type() != 'application/x-www-form-urlencoded':
            return self.send_error(404)
        size = self.headers.get('Content-Length', '')
        if not size.isdecimal() or not 0 < int(size) <= 65536:
            return self.send_error(400)
        try:
            body = self.rfile.read(int(size)).decode()
            fields = parse_qs(body, max_num_fields=20)
        except ValueError:
            return self.send_error(400)
        required = ['service', 'issue', 'name', 'email']
        if fields.get('service') != ['Custom PC build']:
            required.append('device')
        if (fields.get('form-name') != ['quote-request'] or fields.get('bot-field')
                or any(not fields.get(key, [''])[0].strip() for key in required)):
            return self.send_error(400)
        self.send_response(204)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 8891), partial(Preview, directory=PUBLIC)) as server:
        print('Local preview at http://127.0.0.1:8891/ — quote requests stay local.')
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
