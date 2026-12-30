"""Crea i due file da distribuire, senza dipendenze esterne."""
from pathlib import Path
import argparse
import re
import zipfile

ROOT = Path(__file__).resolve().parent
SOURCES = [
    "index.html", "styles.css", "config.js", "data.js", "gallery-catalog.js",
    "auction-catalog.js", "custom-catalog.js", "engine.js", "app.js",
    "test-engine.js", "test-ui.js", "README.md", "GUIDE-MODIFICHE.md", "build.py",
]

def build(out: Path):
    out.mkdir(parents=True, exist_ok=True)
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    # Mantieni URL CDN e riferimenti esterni; incorpora soltanto i file locali.
    css = (ROOT / "styles.css").read_text(encoding="utf-8")
    html = re.sub(r'<link\s+rel="stylesheet"\s+href="styles\.css"\s*/?>',
                  lambda _: "<style>\n" + css + "\n</style>", html)
    for name in (n for n in SOURCES if n.endswith(".js") and not n.startswith("test-")):
        code = (ROOT / name).read_text(encoding="utf-8")
        code = re.sub(r"</script", r"<\\/script", code, flags=re.I)
        token = f'<script src="{name}"></script>'
        if token not in html:
            raise ValueError(f"Script mancante: {name}")
        html = html.replace(token, "<script>\n" + code + "\n</script>")
    if 'href="styles.css"' in html:
        raise ValueError("CSS non incorporato")
    (out / "paris-culture-map.html").write_text(html, encoding="utf-8")
    with zipfile.ZipFile(out / "paris-culture-map.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for name in SOURCES:
            z.write(ROOT / name, name)
    print(f"File creati in {out.resolve()}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default="dist", type=Path)
    build(parser.parse_args().out)
