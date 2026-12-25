"""Refaz o que mostra a ilha no README e no site, a partir da interface em ui/.

    uv run --no-project --with playwright --with pillow python brand/gerar.py

Copia ui/ para docs/ilha (a ilha animada do site) e gera banner.png e estados.*.
Rodar sempre que o desenho da ilha mudar.
"""
import asyncio, io, shutil
from datetime import datetime
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

R = Path(__file__).resolve().parent.parent
UI, ILHA, ASSETS, BRAND = R / "ui", R / "docs/ilha", R / "docs/assets", R / "brand"

AGORA = datetime(2026, 12, 15, 16, 48)  # data fixa: rodar de novo dá a mesma imagem

# relógio adiantado (para os tempos não saírem 00:00), 7 tarefas no dia e olhos sem piscar na foto
ANTES = """(()=>{const a=Element.prototype.animate;Element.prototype.animate=function(...x){return this.matches('.pisca')?null:a.apply(this,x)};
const o=performance.now.bind(performance);window.pular=0;performance.now=()=>o()+window.pular;
try{localStorage.setItem('ci-tasks',JSON.stringify({d:new Date().toDateString(),n:7}))}catch{}})()"""
BASE = """(()=>{islandCfg({aparencia:{escala:%s},uso:{mostrar:true}});islandAnchor('tc');
const h=(d,H,M)=>{const x=new Date();x.setDate(x.getDate()+d);x.setHours(H,M,0,0);return x/1000};
islandUsage({rate_limits:{five_hour:{used_percentage:34,resets_at:h(0,19,20)},seven_day:{used_percentage:61,resets_at:h(3,4,40)}}});
window.ev=(n,s,x)=>islandEvent({hook_event_name:n,session_id:s,cwd:s,...x})})()"""
CENAS = {
    "sessoes": """ev('UserPromptSubmit','claude-island');pular+=65000;ev('UserPromptSubmit','site');
        ev('PreToolUse','claude-island',{tool_name:'Edit',tool_input:{file_path:'island.css',old_string:'a',new_string:'b'}});
        ev('PreToolUse','site',{tool_name:'Grep',tool_input:{pattern:'useEffect'}});pular+=37000;islandHover(true)""",
    "permissao": """ev('UserPromptSubmit','claude-island');
        ev('PermissionRequest','claude-island',{island_id:1,tool_name:'Bash',tool_input:{command:'git push origin main'},permission_suggestions:[1]})""",
    "inicial": "islandHover(true)",
    "ilha": """ev('UserPromptSubmit','claude-island');ev('PreToolUse','claude-island',{tool_name:'Bash',tool_input:{command:'cargo tauri build'}});pular+=102000""",
}


def copiar():
    for n in ("island.css", "island.js"):
        shutil.copyfile(UI / n, ILHA / n)
    html = (UI / "index.html").read_text(encoding="utf-8")
    marca = '<script src="island.js"></script>'
    assert marca in html
    (ILHA / "index.html").write_text(html.replace(marca, marca + '\n<script src="demo.js"></script>'), encoding="utf-8", newline="\n")


async def foto(b, pagina, w, h, dpr, escala=1):
    ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, locale="pt-BR")
    await ctx.clock.set_fixed_time(AGORA)
    await ctx.add_init_script(ANTES)
    pg = await ctx.new_page()
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    await pg.goto((BRAND / pagina).as_uri(), wait_until="networkidle")
    for f in pg.frames:
        if f.name in CENAS:
            await f.evaluate(BASE % escala)
            await f.evaluate("()=>{" + CENAS[f.name] + "}")
    await pg.wait_for_timeout(2500)
    im = Image.open(io.BytesIO(await pg.screenshot(full_page=True))).convert("RGB")
    await ctx.close()
    assert not erros, erros
    return im


async def main():
    copiar()
    async with async_playwright() as p:
        try:
            b = await p.chromium.launch()
        except Exception:
            b = await p.chromium.launch(channel="msedge")
        banner, largo, alto = await asyncio.gather(
            foto(b, "banner.html", 1280, 640, 1, 1.4),
            foto(b, "estados.html", 1560, 360, 2),
            foto(b, "estados.html", 480, 846, 2),
        )
        await b.close()
    for d in (BRAND, ASSETS):
        banner.save(d / "banner.png", optimize=True)
    largo.save(BRAND / "estados.png", optimize=True)
    largo.save(ASSETS / "estados.webp", quality=88, method=6)
    alto.save(ASSETS / "estados-celular.webp", quality=88, method=6)
    for f in (BRAND / "banner.png", BRAND / "estados.png", ASSETS / "estados.webp", ASSETS / "estados-celular.webp"):
        print(f.relative_to(R), Image.open(f).size, f.stat().st_size // 1024, "KB")


asyncio.run(main())
