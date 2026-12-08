#!/usr/bin/env python3
"""Pipeline deterministico de assets e manifesto SHA-256 para a Missao 20A."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_ROOT = REPO_ROOT / "editorial-gallery-20a"
MASTERS_DIR = REPO_ROOT / ".runtime-nextgen" / "mission-20a-masters"
DOWNLOADS_DIR = Path("/home/curto-circuito/Downloads")
PLAYER_ART = Path("/home/curto-circuito/Documentos/DEV/Cassino/apps/player/public")
ARTIFACT_DIR = Path("/home/curto-circuito/.gemini/antigravity-cli/brain/898fe1de-ff32-4268-83db-a7a087a12139")

BG_COLOR = (11, 20, 17)  # #0B1411

SUPPLIED_COVERS = [
    ("touro-obsidiana", "obsidian-bull", "Touro Obsidiana", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_24-1.png", "ACTIVE_SUPPLIED"),
    ("lebre-de-jade", "jade-hare", "Lebre de Jade", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_25-2.png", "ACTIVE_SUPPLIED"),
    ("guardiao-lynx", "guardian-lynx", "Guardião Lynx", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_26-3.png", "ACTIVE_SUPPLIED"),
    ("dragao-de-jade", None, "Dragão de Jade", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_27-4.png", "CONCEPTUAL_PENDING_T4"),
    ("roleta", "roulette_eu", "Roleta", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_28-5.png", "ACTIVE_SUPPLIED"),
    ("dados", "dice", "Dados", "Imagem do ChatGPT 7 de dez. de 2026, 23_14_30-6.png", "ACTIVE_SUPPLIED"),
]

EXISTING_COVERS = [
    ("slots-3x1", "slots_3x1", "Cilindros 3×1", PLAYER_ART / "art/emerald/opt/model-slots-768.webp"),
    ("coinflip", "coinflip", "Cara ou Coroa", PLAYER_ART / "art/emerald/opt/model-coin-768.webp"),
    ("plinko", "plinko", "Pirâmide Plinko", PLAYER_ART / "art/emerald/opt/model-plinko-768.webp"),
    ("limbo", "limbo", "Multiplicador Alvo", PLAYER_ART / "art/emerald/opt/model-limbo-768.webp"),
    ("lunar-rabbit", "lunar-rabbit", "Coelho Lunar 3-4-3", PLAYER_ART / "art/emerald/portfolio/card-lunar-rabbit.jpg"),
    ("imperial-tiger", "imperial-tiger", "Tigre Imperial 3×3", PLAYER_ART / "art/emerald/portfolio/card-imperial-tiger.jpg"),
    ("mines", "mines", "Campo de Cristais", PLAYER_ART / "art/emerald/portfolio/card-mines.jpg"),
    ("wheel", "wheel", "Roda Esmeralda", PLAYER_ART / "art/emerald/portfolio/card-wheel.jpg"),
    ("crash", "crash", "Trajetória Crash", PLAYER_ART / "art/emerald/portfolio/card-crash.jpg"),
    ("jackpot", "jackpot", "Anel Simbólico", PLAYER_ART / "art/emerald/portfolio/card-jackpot.jpg"),
]

REFERENCES = [
    ("hero-desktop-ref", DOWNLOADS_DIR / "Imagem do ChatGPT 7 de dez. de 2026, 23_14_31-7.png"),
    ("hero-mobile-ref", DOWNLOADS_DIR / "Imagem do ChatGPT 7 de dez. de 2026, 23_14_32-8.png"),
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def save_webp(img: Image.Image, dest: Path, size: tuple[int, int], quality: int = 84) -> dict:
    dest.parent.mkdir(parents=True, exist_ok=True)
    resized = img.resize(size, Image.Resampling.LANCZOS)
    resized.save(dest, format="WEBP", quality=quality, method=6)
    rel = dest.relative_to(OUT_ROOT / "public").as_posix()
    return {"path": f"/{rel}", "width": size[0], "height": size[1], "bytes": dest.stat().st_size, "sha256": sha256_file(dest)}


def fit_cover_4_5(img: Image.Image, target_w: int) -> Image.Image:
    target_h = round(target_w * 5 / 4)
    return ImageOps.pad(img.convert("RGB"), (target_w, target_h), method=Image.Resampling.LANCZOS, color=BG_COLOR, centering=(0.5, 0.5))


def compose_hero_desktop(src: Path) -> Image.Image:
    """Estende a area escura esquerda com degradê suave para manter 8:3 (2560x960) sem cortar os personagens."""
    with Image.open(src) as raw:
        im = raw.convert("RGBA")
    w, h = im.size
    edge_px = [im.getpixel((2, y))[:3] for y in range(0, h, max(1, h // 40))]
    edge_col = tuple(sum(c[i] for c in edge_px) // len(edge_px) for i in range(3))
    canvas_w = round(h * 8 / 3)
    canvas = Image.new("RGBA", (canvas_w, h), (*edge_col, 255))
    paste_x = max(0, canvas_w - w)
    feather = min(340, w // 3)
    alpha = Image.new("L", (w, h), 255)
    draw = ImageDraw.Draw(alpha)
    for x in range(feather):
        t = x / feather
        draw.line([(x, 0), (x, h)], fill=int(255 * (t * t * (3 - 2 * t))))
    im.putalpha(alpha)
    canvas.alpha_composite(im, (paste_x, 0))
    return canvas.convert("RGB")


def compose_hero_mobile() -> Image.Image:
    """Composicao compacta 1080x960 com templo 18C e Touro Obsidiana canonico T4 na metade direita."""
    bg_path = PLAYER_ART / "art/auth-18c/backdrops/sanctuary-guardians-emerald.webp"
    bull_path = PLAYER_ART / "art/obsidian-bull-13d3/guardian-bull-idle.png"
    with Image.open(bg_path) as bg_raw, Image.open(bull_path) as bull_raw:
        bg = ImageOps.fit(bg_raw.convert("RGBA"), (1080, 960), method=Image.Resampling.LANCZOS, centering=(0.55, 0.45))
        shade = Image.new("RGBA", (1080, 960), (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shade)
        for x in range(740):
            t = 1.0 - (x / 740.0)
            sdraw.line([(x, 0), (x, 960)], fill=(11, 20, 17, int(238 * (t ** 1.15))))
        bg = Image.alpha_composite(bg, shade)
        glow = Image.new("RGBA", (1080, 960), (0, 0, 0, 0))
        gdraw = ImageDraw.Draw(glow)
        gdraw.ellipse((460, 140, 1070, 880), fill=(16, 194, 122, 48))
        glow = glow.filter(ImageFilter.GaussianBlur(56))
        bg = Image.alpha_composite(bg, glow)
        bull = bull_raw.convert("RGBA").resize((760, 760), Image.Resampling.LANCZOS)
        b_alpha = bull.getchannel("A")
        b_fade = Image.new("L", bull.size, 255)
        fdraw = ImageDraw.Draw(b_fade)
        for y in range(650, 760):
            t = (760 - y) / 110.0
            fdraw.line([(0, y), (760, y)], fill=int(255 * t))
        from PIL import ImageChops
        bull.putalpha(ImageChops.multiply(b_alpha, b_fade))
        bg.alpha_composite(bull, (380, 200))
    return bg.convert("RGB")


def resolve_hero_desktop() -> Path:
    env_p = os.environ.get("HERO_DESKTOP_SRC")
    if env_p and Path(env_p).is_file():
        return Path(env_p)
    matches = sorted(ARTIFACT_DIR.glob("hero_desktop_clean_*.jpg"))
    if matches:
        return matches[-1]
    raise FileNotFoundError("hero_desktop_clean_*.jpg nao encontrado")


def main() -> None:
    (MASTERS_DIR / "covers").mkdir(parents=True, exist_ok=True)
    (MASTERS_DIR / "references").mkdir(parents=True, exist_ok=True)
    (MASTERS_DIR / "heroes").mkdir(parents=True, exist_ok=True)

    brand_dir = OUT_ROOT / "public/art/brand"
    brand_dir.mkdir(parents=True, exist_ok=True)
    for name in ("logo_simbolo.svg", "logo_principal.svg"):
        shutil.copy2(PLAYER_ART / "brand" / name, brand_dir / name)

    manifest = {"mission": "20A", "brand": "Esmeralda Bet", "scope": "homologacao_privada_sintetica", "assets": [], "references": []}

    for slug, reg_id, title, fname, status in SUPPLIED_COVERS:
        src = DOWNLOADS_DIR / fname
        master_copy = MASTERS_DIR / "covers" / f"{slug}.png"
        shutil.copy2(src, master_copy)
        with Image.open(src) as im:
            rgb = im.convert("RGB")
            w0, h0 = rgb.size
            derivs = [save_webp(rgb, OUT_ROOT / "public/art/catalog" / slug / f"{w}.webp", (w, round(w * h0 / w0))) for w in (240, 480, 768)]
        manifest["assets"].append({
            "slug": slug, "registryId": reg_id, "title": title, "status": status, "embeddedTitle": True,
            "focalPoint": {"x": 0.5, "y": 0.42}, "license": "OWNER_PROVIDED_CONCEPT_ORIGINAL",
            "provenance": f"downloads/{fname}", "masterSha256": sha256_file(master_copy),
            "masterDimensions": {"width": w0, "height": h0}, "derivatives": derivs,
        })

    for slug, reg_id, title, src in EXISTING_COVERS:
        with Image.open(src) as im:
            w0, h0 = im.size
            derivs = [save_webp(fit_cover_4_5(im, w), OUT_ROOT / "public/art/catalog" / slug / f"{w}.webp", (w, round(w * 5 / 4))) for w in (240, 480)]
        manifest["assets"].append({
            "slug": slug, "registryId": reg_id, "title": title, "status": "ACTIVE_LOCAL_EXISTING", "embeddedTitle": False,
            "focalPoint": {"x": 0.5, "y": 0.48}, "license": "ORIGINAL_CORE_ZERO_APPROVED",
            "provenance": src.relative_to(PLAYER_ART).as_posix(), "masterSha256": sha256_file(src),
            "masterDimensions": {"width": w0, "height": h0}, "derivatives": derivs,
        })

    hero_desktop_img = compose_hero_desktop(resolve_hero_desktop())
    hero_mobile_img = compose_hero_mobile()
    for key, img, targets, fpt in [
        ("hero-desktop", hero_desktop_img, [(1280, 480), (2560, 960)], {"x": 0.72, "y": 0.35}),
        ("hero-mobile", hero_mobile_img, [(390, 346), (768, 682), (1080, 960)], {"x": 0.72, "y": 0.32}),
    ]:
        master_hero = MASTERS_DIR / "heroes" / f"{key}.png"
        img.save(master_hero, format="PNG")
        derivs = [save_webp(img, OUT_ROOT / "public/art/editorial/home" / f"{key}-{sz[0]}.webp", sz, quality=86) for sz in targets]
        manifest["assets"].append({
            "slug": key, "registryId": key, "title": f"Banner Limpo ({key})", "status": "HERO_CLEAN", "embeddedTitle": False,
            "focalPoint": fpt, "license": "ORIGINAL_GENERATED_CLEAN_20A",
            "provenance": f".runtime-nextgen/mission-20a-masters/heroes/{key}.png", "masterSha256": sha256_file(master_hero),
            "masterDimensions": {"width": img.size[0], "height": img.size[1]}, "derivatives": derivs,
        })

    for ref_id, src in REFERENCES:
        dest = MASTERS_DIR / "references" / f"{ref_id}.png"
        shutil.copy2(src, dest)
        with Image.open(src) as im:
            w0, h0 = im.size
        manifest["references"].append({
            "id": ref_id, "status": "REFERENCE_ONLY_FORBIDDEN_AS_BG", "provenance": f"downloads/{src.name}",
            "masterSha256": sha256_file(dest), "dimensions": {"width": w0, "height": h0},
        })

    lines = [
        "{",
        f'  "mission": {json.dumps(manifest["mission"])},',
        f'  "brand": {json.dumps(manifest["brand"])},',
        f'  "scope": {json.dumps(manifest["scope"])},',
        '  "assets": [',
    ]
    for i, a in enumerate(manifest["assets"]):
        comma = "," if i + 1 < len(manifest["assets"]) else ""
        lines.append("    " + json.dumps(a, ensure_ascii=False) + comma)
    lines.append('  ],')
    lines.append('  "references": [')
    for i, r in enumerate(manifest["references"]):
        comma = "," if i + 1 < len(manifest["references"]) else ""
        lines.append("    " + json.dumps(r, ensure_ascii=False) + comma)
    lines.append("  ]")
    lines.append("}")
    (OUT_ROOT / "asset-manifest.json").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"MANIFEST_OK assets={len(manifest['assets'])} refs={len(manifest['references'])}")


if __name__ == "__main__":
    main()
