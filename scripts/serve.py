import argparse
import subprocess
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('serve_dir')
parser.add_argument('-w', '--watch', nargs='*', default=[])
parser.add_argument('-p', '--port', type=int, default=8081)
args = parser.parse_args()

serve_dir: str = args.serve_dir
watch_dirs: list[str] = args.watch
port: int = args.port


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        self.extensions_map.update({'.html': 'text/html; charset=UTF-8'})
        super().__init__(*args, directory=serve_dir, **kwargs)


def run_server():
    server = ThreadingHTTPServer(('localhost', port), Handler)
    print(f'Server started at http://localhost:{port}/')
    server.serve_forever()


def get_mtimes() -> dict[Path, int]:
    mtimes = {}
    for root in map(Path, watch_dirs):
        files = root.rglob('*') if root.is_dir() else [root]
        for file in files:
            if file.name.startswith('.#') or '__pycache__' in file.parts:
                continue
            try:
                if file.is_file():
                    mtimes[file] = file.stat().st_mtime_ns
            except (FileNotFoundError, PermissionError):
                continue
    return mtimes


def rebuild(regenerate: bool) -> bool:
    try:
        if regenerate:
            subprocess.run([sys.executable, 'gen.py'], check=True)
        subprocess.run(['ninja'], check=True)
        if regenerate:
            subprocess.run(['ninja', '-t', 'cleandead'], check=True)
    except subprocess.CalledProcessError:
        print('Build failed; will retry after the next change.')
        return False
    return True


last_mtimes = get_mtimes()
built = rebuild(regenerate=True)

server_thread = threading.Thread(target=run_server, daemon=True)
server_thread.start()

try:
    while True:
        time.sleep(1)
        current_mtimes = get_mtimes()

        if current_mtimes != last_mtimes:
            print('\nChange detected! Rebuilding...')
            regenerate = (
                not built
                or current_mtimes.keys() != last_mtimes.keys()
                or any(
                    current_mtimes.get(path) != last_mtimes.get(path)
                    for path in (Path('gen.py'), Path('ninja_syntax.py'))
                )
            )
            last_mtimes = current_mtimes
            built = rebuild(regenerate)
except KeyboardInterrupt:
    print('\nStopping server...')
