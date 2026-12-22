import argparse
import json
from datetime import datetime
from pathlib import Path

from date_utils import parse_org_date


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    parser.add_argument('entries', type=Path, nargs='*')
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)

    collection_entries: list[dict[str, str]] = []

    for source_file in args.entries:
        with source_file.open('rb') as fp:
            entry = json.load(fp)

        entry['link'] = f'/{entry["path"]}'
        collection_entries.append(entry)

    collection_entries.sort(
        key=lambda entry: (
            parse_org_date(entry['date']) if entry.get('date') else datetime.min
        ),
        reverse=True,
    )

    with args.output.open('w', encoding='utf-8') as fp:
        json.dump(collection_entries, fp)


if __name__ == '__main__':
    main()
