import pathlib, base64
root = pathlib.Path(__file__).parent / "src"
css = (root / "style.css").read_text()
js = "\n".join((root / f).read_text() for f in ["core.js", "views.js", "editors.js", "docs.js", "import.js", "slips.js", "planner.js"])
js = js.replace("__LOGO_DATA_URI__", "data:image/png;base64," + base64.b64encode((root / "logo.png").read_bytes()).decode())
html = f"""<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Morpheus รายรับค่าเรียน</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=Lexend:wght@300;400;500;600;700&family=Lexend+Giga:wght@400;500;600&display=swap" rel="stylesheet">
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
out = root.parent / "dist" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_text(html)
print(out, len(html))
