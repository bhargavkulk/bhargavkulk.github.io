import argparse
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from feedgen.feed import FeedGenerator
from date_utils import parse_org_date

INDIA = ZoneInfo('Asia/Kolkata')


URL = 'https://bhargavkulk.github.io/'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('index', type=Path)
    parser.add_argument('fragments', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with args.index.open('rb') as fp:
        index: list[dict] = json.load(fp)
    fg = FeedGenerator()
    fg.id(URL)
    fg.title('Bhargav Kulkarni | Blog')
    fg.description('Blog posts from Bhargav Kulkarni.')
    fg.link(href=URL, rel='alternate')
    fg.author({'name': 'Bhargav Kulkarni', 'email': 'bhargavkishork@gmail.com'})
    for entry in index:
        feed_entry = fg.add_entry(order='append')
        feed_entry.id(URL + entry['path'])
        feed_entry.title(entry['title'])
        feed_entry.link(href=URL + entry['path'])
        if entry.get('date'):
            published = parse_org_date(entry['date']).replace(tzinfo=INDIA)
            feed_entry.published(published)
            feed_entry.updated(published)

        post_html = args.fragments.joinpath(entry['path']).read_text(encoding='utf-8')
        feed_entry.content(post_html, type='CDATA')

    args.output.mkdir(parents=True, exist_ok=True)
    atom_file = args.output / f'{args.index.stem}_atom.xml'
    rss_file = args.output / f'{args.index.stem}_rss.xml'
    fg.atom_file(str(atom_file))
    fg.rss_file(str(rss_file))


if __name__ == '__main__':
    main()
