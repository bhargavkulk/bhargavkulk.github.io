import argparse
import json
from pathlib import Path

from mako.lookup import TemplateLookup


class TrackingLookup(TemplateLookup):
    def __init__(self):
        super().__init__(directories=['templates'], input_encoding='utf-8')
        self.loaded: set[str] = set()

    def get_template(self, uri):
        template = super().get_template(uri)
        self.loaded.add(template.filename)
        return template


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('metadata', type=Path)
    parser.add_argument('extra', type=Path, nargs='?')
    args = parser.parse_args()

    metadata = json.loads(args.metadata.read_bytes())
    if 'content' in metadata:
        raise ValueError('The generator reserves "content" for HTML fragments.')
    metadata.setdefault('title', metadata.get('id', ''))
    if args.extra is not None:
        if args.extra.suffix == '.html':
            metadata['content'] = args.extra.read_text(encoding='utf-8')
        else:
            metadata[args.extra.stem] = json.loads(args.extra.read_bytes())

    lookup = TrackingLookup()
    template = lookup.get_template(metadata['template'])
    args.output.write_text(template.render(**metadata), encoding='utf-8')

    # Ninja reads this Make-style depfile and records inherited templates too.
    paths = [str(args.output), *sorted(lookup.loaded)]
    target, *dependencies = [path.replace(' ', r'\ ') for path in paths]
    Path(f'{args.output}.d').write_text(f'{target}: {" ".join(dependencies)}\n')


if __name__ == '__main__':
    main()
