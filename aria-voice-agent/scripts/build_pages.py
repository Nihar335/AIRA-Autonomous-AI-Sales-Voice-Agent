"""Build the GitHub Pages copy of Aira into ../docs (the repository's top-level docs/ folder).

GitHub Pages serves static files only, so this copy has the full interface and the recorded
sample call, and frontend/pages-demo.js explains that live calls need the Python server.

Run from aria-voice-agent/:   python scripts/build_pages.py
Then commit the docs/ folder. GitHub Pages serves it from the main branch, /docs.
"""
from pathlib import Path
import shutil

APP = Path(__file__).resolve().parent.parent          # aria-voice-agent/
FRONTEND = APP / "frontend"
OUT = APP.parent / "docs"                              # <repo>/docs

SKIP = {"dev-worstcase.js"}                            # local-only test data switch

# Opens on the customer page (the server's home is the admin sign-in), then loads the
# preview add-on after the app's own scripts.
HEAD_HOOK = '<script>if (!location.hash) history.replaceState(null, "", "#customer");</script>\n</head>'
BODY_HOOK = '<script src="app.js"></script>\n<script src="pages-demo.js"></script>'
EXTRA_CSS = """
/* GitHub Pages preview (pages-demo.js) */
.preview-pill { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
@media (max-width: 640px) { .preview-pill span { display: none; } }
.live-link { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 18px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 6px 0 2px;
             background: var(--ink); color: var(--on-ink); }
"""


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(FRONTEND, OUT, ignore=lambda d, names: [n for n in names if n in SKIP])

    index = OUT / "index.html"
    html = index.read_text(encoding="utf-8")
    assert "</head>" in html and '<script src="app.js"></script>' in html, "index.html changed: update build_pages.py"
    html = html.replace("</head>", HEAD_HOOK, 1).replace('<script src="app.js"></script>', BODY_HOOK, 1)
    index.write_text(html, encoding="utf-8")

    css = OUT / "styles.css"
    css.write_text(css.read_text(encoding="utf-8") + EXTRA_CSS, encoding="utf-8")

    # The architecture page and diagram, served next to the app.
    shutil.copy2(APP / "docs" / "architecture.html", OUT / "architecture.html")
    shutil.copy2(APP / "docs" / "architecture.svg", OUT / "architecture.svg")
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {sum(1 for _ in OUT.rglob('*') if _.is_file())} files into {OUT}")


if __name__ == "__main__":
    main()
