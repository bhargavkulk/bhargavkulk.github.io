import json
import re
from pathlib import Path

import ninja_syntax

# TODO make ninja_syntax.py work with Path

gen = ninja_syntax.Writer(open('build.ninja', 'w'))

# - General config -----------------------------------------------------------------------------------------
CONTENT = Path('content/')
CACHE = Path('cache/')
ASSETS = Path('assets/')
DENOTE_LINKS = CACHE / 'denote-links.json'


# - File format config -----------------------------------------------------------------------------
gen.rule('copy', 'cp $in $out')
gen.rule(
    'org',
    f'DENOTE_LINKS={DENOTE_LINKS} pandoc -f org+smart --shift-heading-level-by=1 '
    '--syntax-highlighting default -t html --mathml --lua-filter filters/org.lua $in -o $out',
    restat=True,
)

# - Collections config -----------------------------------------------------------------------------
COLLECTIONS = {
    'blog': {
        'template': 'blog_index.mako',
        'title': 'Blog',
    },
    'research': {
        'template': 'research_index.mako',
        'title': 'Research',
    },
}

SILOS = {
    'garden',
}


# - Common data and functions ----------------------------------------------------------------------
def write_json(path: Path, data: dict) -> None:
    contents = json.dumps(data, sort_keys=True).encode()
    if not path.exists() or path.read_bytes() != contents:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(contents)


content_files = sorted(
    path
    for path in CONTENT.rglob('*')
    if path.is_file() and not path.name.startswith('.')
)

links = {}
for silo in SILOS:
    silo_dir = CONTENT / silo
    if not silo_dir.is_dir():
        raise ValueError(f'Denote silo {silo_dir} does not exist.')

    for source in content_files:
        if source.parent != silo_dir:
            continue
        match = re.match(r'^(\d{8}T\d{6})(?:--|$)', source.stem)
        if match:
            identifier = match.group(1)
            if identifier in links:
                raise ValueError(f'Duplicate Denote identifier {identifier}.')
            links[identifier] = (
                '/' + source.relative_to(CONTENT).with_suffix('.html').as_posix()
            )

write_json(DENOTE_LINKS, {'denote-links': links})


# - Build cache ------------------------------------------------------------------------------------
gen.rule(
    'fill_template',
    'uv run python scripts/fill_template.py $out $in',
    depfile='$out.d',
    deps='gcc',
)


def render(metadata: Path, extra: Path | None = None) -> None:
    page = Path('www') / metadata.relative_to(CACHE).with_suffix('.html')
    inputs = [str(metadata)]
    if extra is not None:
        inputs.append(str(extra))
    gen.build(
        str(page),
        'fill_template',
        inputs,
        implicit=['scripts/fill_template.py', 'scripts/date_utils.py'],
    )


for source in content_files:
    mdata = (CACHE / source.relative_to(CONTENT)).with_suffix('.json')
    if source.suffix == '.org':
        fragment = mdata.with_suffix('.html')
        gen.build(
            str(fragment),
            'org',
            str(source),
            implicit=['filters/org.lua', str(DENOTE_LINKS)],
            implicit_outputs=str(mdata),
        )
        render(mdata, fragment)
    elif source.suffix == '.json':
        gen.build(str(mdata), 'copy', str(source))
        render(mdata)
    else:
        raise ValueError(f'Unknown content file format {source.suffix}.')

# - Generate collection indices --------------------------------------------------------------------
gen.rule(
    'collection_index',
    'uv run python scripts/generate_index.py $out $in',
)

# ASSUMES collections are flat, i.e. no folders within a collection
for collection, config in COLLECTIONS.items():
    collection_dir = CONTENT / collection
    # If declared in config, collection folder MUST exist
    if not collection_dir.is_dir():
        raise ValueError(
            f'Collection directory {collection_dir} either does not exists or is a file.'
        )

    cache_dir = CACHE / collection
    collection_metadata = {
        'title': config['title'],
        'template': config['template'],
        'path': f'{collection}/index.html',
        'link': f'/{collection}/index.html',
        'slug': 'index',
    }
    index_metadata = cache_dir / 'index.json'
    write_json(index_metadata, collection_metadata)

    index = CACHE / f'{collection}_index.json'
    collection_metadatas = [
        str((cache_dir / path.name).with_suffix('.json'))
        for path in content_files
        if path.parent == collection_dir
    ]
    gen.build(
        str(index),
        'collection_index',
        collection_metadatas,
        implicit=['scripts/generate_index.py', 'scripts/date_utils.py'],
    )
    render(index_metadata, index)

# Blog feeds
gen.rule(
    'blog_feed',
    'uv run python scripts/generate_feed.py cache/blog_index.json cache www',
)
blog_fragments = [
    str((CACHE / source.relative_to(CONTENT)).with_suffix('.html'))
    for source in content_files
    if source.parent == CONTENT / 'blog' and source.suffix == '.org'
]
gen.build(
    ['www/blog_index_atom.xml', 'www/blog_index_rss.xml'],
    'blog_feed',
    'cache/blog_index.json',
    implicit=['scripts/generate_feed.py', 'scripts/date_utils.py', *blog_fragments],
)

# Copy assets
for source in ASSETS.rglob('*'):
    if source.is_file():
        out = Path('www') / source.relative_to(ASSETS)
        gen.build(str(out), 'copy', str(source))

gen.close()
