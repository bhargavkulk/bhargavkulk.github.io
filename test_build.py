import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree


class SiteBuild(unittest.TestCase):
    def test_incremental_build(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        for name in ('gen.py', 'ninja_syntax.py', 'filters', 'scripts', 'templates'):
            (root / name).symlink_to(Path(__file__).parent / name)
        for collection in ('blog', 'garden', 'research'):
            (root / 'content' / collection).mkdir(parents=True)
        (root / 'content/blog/.DS_Store').touch()
        note = root / 'content/garden/20260101T120000--note.org'
        note.write_text('First draft')
        for title, date in [('A', '2026-01-01'), ('B', '2026-02-01')]:
            (root / f'content/blog/{title}.org').write_text(
                f'#+title: {title}\n#+date: {date}\n\n[[denote:20260101T120000][Note]]'
            )

        def build():
            subprocess.run([sys.executable, 'gen.py'], cwd=root, check=True)
            subprocess.run(['ninja', '--quiet'], cwd=root, check=True)
            return {
                p: p.stat().st_mtime_ns
                for p in (root / 'www').rglob('*')
                if p.is_file()
            }

        before = build()
        self.assertIn(
            f'/garden/{note.stem}.html', (root / 'www/blog/A.html').read_text()
        )
        atom = ElementTree.parse(root / 'www/blog_index_atom.xml')
        self.assertEqual(
            [e.findtext('{*}published') for e in atom.findall('{*}entry')],
            ['2026-02-01T00:00:00+05:30', '2026-01-01T00:00:00+05:30'],
        )
        note.write_text('Second draft')
        after = build()
        page = root / f'www/garden/{note.stem}.html'
        self.assertIn('Second draft', page.read_text())
        self.assertEqual([p for p in after if after[p] != before[p]], [page])
