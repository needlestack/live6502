# The page's dev server: python3's http.server, but telling the browser to check every file
# again on each load.
#
#   python3 tools/serve.py            (then http://127.0.0.1:8650/)
#
# Why: plain http.server sends no Cache-Control, so a browser caches the ES modules by its own
# rule of thumb. After an edit it could load a new index.html or main.js with an old
# instructions.js; the imports then don't match, the module graph fails, and the page shows
# only its static HTML (seen 2026-12-05 in Chrome). "no-cache" means "revalidate", not "never
# store": unchanged files still come back as a quick 304.

import functools
import http.server
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
PORT = 8650


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT))
    print(f'serving {os.path.abspath(ROOT)} at http://127.0.0.1:{PORT}/')
    server.serve_forever()
