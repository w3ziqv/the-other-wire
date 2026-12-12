"""Pack the offline explorable, static site, source archive and reader test."""
from base64 import b64encode
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
OUT = ROOT.parent
STYLES = ['notebook.css', 'lab.css']
SCRIPTS = ['words.js', 'circuit.js', 'experiment.js']
ASSETS = [f.relative_to(ROOT).as_posix() for folder in ('fonts', 'art')
          for f in sorted((ROOT / folder).iterdir()) if f.suffix in ('.woff2', '.txt', '.svg')]
SITE = ['index.html', *STYLES, *SCRIPTS, *ASSETS]

def read(name):
    return (ROOT / name).read_text(encoding='utf-8')

def data(name, mime):
    return 'data:' + mime + ';base64,' + b64encode((ROOT / name).read_bytes()).decode()

def archive(filename, names, prefix=''):
    with ZipFile(OUT / filename, 'w', ZIP_DEFLATED) as out:
        for name in names:
            out.write(ROOT / name, prefix + name)

def build():
    html = read('index.html')
    for name in STYLES:
        html = html.replace(f'<link rel="stylesheet" href="{name}">', '<style>' + read(name) + '</style>')
    for name in ASSETS:
        if name.endswith('.svg'):
            html = html.replace(name, data(name, 'image/svg+xml'))
        if name.endswith('.woff2'):
            html = html.replace(name, data(name, 'font/woff2'))
    scripts = ''
    for name in SCRIPTS:
        html = html.replace(f'<script src="{name}" defer></script>', '')
        scripts += '<script>' + read(name) + '</script>\n'
    licenses = '\n'.join(read(f) for f in ASSETS if f.endswith('.txt'))
    html = html.replace('</body>', scripts + '</body>').replace('</html>', '<!-- Licenses and credits\n' + licenses + '-->\n</html>')
    (OUT / 'The-Other-Wire.html').write_text(html, encoding='utf-8')
    trial = read('tests/session.html').replace('NOTEBOOK_BASE64', b64encode(html.encode()).decode())
    (OUT / 'Proby-z-czytelnikami.html').write_text(trial, encoding='utf-8')
    archive('The-Other-Wire-site.zip', SITE)
    archive('The-Other-Wire.zip', SITE + ['README.md', 'build.py', 'docs/thumbnail.png', '.nojekyll', '.gitignore',
            'tests/circuit.test.js', 'tests/session.html', 'tests/browser.py'], 'the-other-wire/')

if __name__ == '__main__':
    build()
