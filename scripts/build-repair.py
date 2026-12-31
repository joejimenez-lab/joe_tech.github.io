#!/usr/bin/env python3
"""Validate and package the repair site and the selected portfolio page."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from xml.etree import ElementTree
import shutil

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'frontend' / 'public'
OUTPUT = ROOT / 'dist'
PAGES = ('index.html', 'services.html', 'prices.html', 'about.html', 'contact.html', 'portfolio.html', 'teardown.html')
ICONS = Path('assets/icons.svg')
# The wordmark and device labels already name these illustrations.
DECORATIVE_IMAGES = {'assets/favicon.svg', 'assets/images/devices.webp'}

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs, self.ids, self.labels, self.fields = [], [], [], []
        self.heading_count = 0
        self.options = {}
        self.select = self.option = None
        self.quote_form, self.quote_fields = {}, {}
        self.in_quote = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'h1':
            self.heading_count += 1
        if tag == 'label':
            self.labels.append(attrs.get('for'))
        if tag == 'form' and attrs.get('id') == 'repair-form':
            self.quote_form = attrs
            self.in_quote = True
        if tag in ('input', 'textarea', 'select'):
            if tag != 'input' or attrs.get('type') != 'hidden':
                self.fields.append(attrs.get('id'))
            if self.in_quote and 'name' in attrs:
                self.quote_fields[attrs['name']] = attrs
        if tag == 'select':
            self.select = attrs.get('id')
            self.options[self.select] = set()
        if tag == 'option' and self.select:
            self.option = []
            self.option_value = attrs.get('value')
        if tag == 'img':
            src = attrs.get('src', '')
            decorative = urlsplit(src).path in DECORATIVE_IMAGES or attrs.get('aria-hidden') == 'true'
            if 'alt' not in attrs or not all(attrs.get(key) for key in ('width', 'height')):
                raise ValueError(f'Image needs alt, width and height attributes: {src}')
            if not decorative and not (attrs['alt'] or '').strip():
                raise ValueError(f'Content image needs descriptive alt text: {src}')
        for key in ('src', 'href'):
            if key in attrs:
                self.refs.append(attrs[key])

    def handle_data(self, data):
        if self.option is not None:
            self.option.append(data)

    def handle_endtag(self, tag):
        if tag == 'form':
            self.in_quote = False
        if tag == 'option' and self.option is not None:
            text = ' '.join(''.join(self.option).split())
            self.options[self.select].add(self.option_value if self.option_value is not None else text)
            self.option = None
        if tag == 'select':
            self.select = None


def validate_quote_form(page):
    form, fields = page.quote_form, page.quote_fields
    if (form.get('name') != 'quote-request' or form.get('method', '').lower() != 'post'
            or form.get('data-netlify') != 'true' or form.get('netlify-honeypot') != 'bot-field'):
        raise ValueError('Invalid Netlify quote form configuration in contact.html')
    expected = {'form-name', 'subject', 'bot-field', 'name', 'email', 'phone', 'service', 'device', 'budget', 'display', 'issue'}
    missing = expected.difference(fields)
    if missing:
        raise ValueError(f'Missing quote fields in contact.html: {", ".join(sorted(missing))}')
    if (fields['form-name'].get('type') != 'hidden' or fields['form-name'].get('value') != form['name']
            or 'disabled' in fields['form-name'] or 'disabled' in fields['bot-field']):
        raise ValueError('Invalid Netlify form name or honeypot field in contact.html')
    subject = fields['subject']
    if (subject.get('type') != 'hidden' or 'disabled' in subject
            or '%{submissionId}' not in subject.get('value', '')):
        raise ValueError('Use a unique Netlify submission ID in the quote email subject')
    if (fields['email'].get('type') != 'email' or 'required' in fields['phone']
            or any('required' not in fields[key] or 'disabled' in fields[key] for key in ('name', 'email'))):
        raise ValueError('Quotes require a name and email, with an optional phone number')


def validate_quote(url, options, name):
    params = parse_qs(url.query, keep_blank_values=True)
    if 'repair' not in params and 'display' not in params:
        return
    repair = params.get('repair', [])
    if url.fragment != 'repair-form' or len(repair) != 1 or repair[0] not in options.get('service', ()):
        raise ValueError(f'Invalid repair link in {name}: {url.geturl()}')
    if 'display' in params:
        display = params['display']
        if repair != ['Screen repair'] or len(display) != 1 or display[0] not in options.get('display', ()):
            raise ValueError(f'Invalid display selection in {name}: {url.geturl()}')


def validate_site():
    pages, assets = {}, set()
    icons = {el.get('id') for el in ElementTree.parse(PUBLIC / ICONS).iterfind('.//{*}symbol')}
    for name in PAGES:
        parsed = Page()
        source = (PUBLIC / name).read_text()
        parsed.feed(source)
        parsed.close()
        if parsed.heading_count != 1 or len(parsed.ids) != len(set(parsed.ids)):
            raise ValueError(f'Invalid page structure: {name}')
        if not set(parsed.fields).issubset(parsed.labels):
            raise ValueError(f'Unlabelled form control: {name}')
        pages[name] = parsed

    validate_quote_form(pages['contact.html'])
    for name, parsed in pages.items():
        for ref in parsed.refs:
            url = urlsplit(ref)
            if url.scheme or url.netloc:
                continue
            relative = Path(unquote(url.path)) if url.path else Path(name)
            target = (PUBLIC / relative).resolve()
            if not target.is_relative_to(PUBLIC.resolve()) or not target.is_file():
                raise ValueError(f'Missing or invalid local link in {name}: {ref}')
            if url.fragment and relative.name in pages:
                if url.fragment not in pages[relative.name].ids:
                    raise ValueError(f'Missing anchor in {name}: {ref}')
            if relative == ICONS and url.fragment and url.fragment not in icons:
                raise ValueError(f'Missing icon in {name}: {ref}')
            if relative == Path('contact.html'):
                validate_quote(url, pages['contact.html'].options, name)
            if relative.as_posix() not in PAGES:
                assets.add(relative)

    # Include font files referenced only by CSS and their redistribution licenses.
    for font in (PUBLIC / 'assets/fonts').iterdir():
        if font.suffix in ('.woff', '.woff2', '.ttf', '.otf'):
            license_path = font.with_name(f'{font.stem}-OFL.txt')
            if not license_path.is_file():
                raise ValueError(f'Missing font license: {license_path.name}')
            assets.update((font.relative_to(PUBLIC), license_path.relative_to(PUBLIC)))

    # Transitive ES module dependencies and the bundled library license.
    for relative in ('assets/js/teardown-model.js', 'assets/vendor/meshopt/meshopt_decoder.mjs', 'assets/vendor/meshopt/LICENSE.md', 'assets/vendor/three/three.module.min.js',
                     'assets/vendor/three/three.core.min.js', 'assets/vendor/three/LICENSE',
                     'assets/vendor/three/GLTFLoader.js', 'assets/vendor/three/BufferGeometryUtils.js',
                     'assets/models/iphone-12-teardown.glb'):
        relative = Path(relative)
        if not (PUBLIC / relative).is_file():
            raise ValueError(f'Missing 3D dependency: {relative}')
        assets.add(relative)

    return assets


def main():
    assets = validate_site()
    # Only replace the generated directory owned by this script.
    if OUTPUT.exists():
        if not (OUTPUT / '.repair-build').is_file():
            raise ValueError('Refusing to replace a dist directory not created by this build')
        shutil.rmtree(OUTPUT)
    OUTPUT.mkdir()
    for relative in [Path(name) for name in PAGES] + sorted(assets):
        target = OUTPUT / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(PUBLIC / relative, target)
    (OUTPUT / '.repair-build').write_text('Generated by scripts/build-repair.py\n')
    print(f'Repair site built: {len(PAGES)} pages, {len(assets)} assets. Links, quote options, icons, headings, images, and form labels validated.')

if __name__ == '__main__':
    main()
