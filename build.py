# Joins src/ into single-page apps:
#   dist/index.html    the website (Vercel): Firebase sign-in and database (src/cloud.js + firebase-config.json)
#   claude/index.html  the claude.ai artifact: database and sign-in from claude.ai
# and writes api/_config.js (the Firebase project id for the slip-reading function).
import base64, json, pathlib, sys

root = pathlib.Path(__file__).parent
src = root / "src"
APP = ["core.js", "views.js", "editors.js", "docs.js", "import.js", "slips.js", "planner.js", "billsfile.js", "move.js"]
BOOT = "\nshell(); render(); connect(); connectUser();\n"
css = (src / "style.css").read_text()
logo = "data:image/png;base64," + base64.b64encode((src / "logo.png").read_bytes()).decode()
cfg = json.loads((root / "firebase-config.json").read_text())


def page(js):
    js = js.replace("__LOGO_DATA_URI__", logo).replace("</script", "<\\/script")
    return f"""<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Morpheus รายรับค่าเรียน</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=Lexend:wght@300;400;500;600;700&family=Lexend+Giga:wght@400;500;600&family=Yesteryear&family=Comic+Neue:ital,wght@1,400&display=swap" rel="stylesheet">
<style>
{css}
</style>
</head>
<body>
<script>
{js}
</script>
</body>
</html>
"""


app = "\n".join((src / f).read_text() for f in APP)
web = f"const MP_FIREBASE = {json.dumps(cfg, ensure_ascii=False)};\n" + (src / "cloud.js").read_text() + "\n" + app + BOOT
claude = "const MP_CLOUD = null; // claude.ai build: see src/cloud.js for the website\n" + app + BOOT

outs = {root / "dist" / "index.html": page(web), root / "claude" / "index.html": page(claude)}
extra = sys.argv[1:]  # optional extra copies of the claude.ai build (local tests)
for p in extra:
    outs[pathlib.Path(p)] = outs[root / "claude" / "index.html"]
for p, html in outs.items():
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(html)
    print(p, len(html))
(root / "api" / "_config.js").write_text(
    "// written by build.py from firebase-config.json\n"
    f"export const projectId = {json.dumps(cfg.get('projectId', ''))};\n")
