#!/usr/bin/env python3
"""Pipeline deterministico de assets e manifesto SHA-256 para a Missao 20A / 20A.1."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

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
    ("slots-3x1", "slots_3x1", "Cilindros 3×1", PLAYER_ART / "art/emerald/opt/model-slots-768.webp", None),
    ("coinflip", "coinflip", "Cara ou Coroa", PLAYER_ART / "art/emerald/opt/model-coin-768.webp", None),
    ("plinko", "plinko", "Pirâmide Plinko", PLAYER_ART / "art/emerald/opt/model-plinko-768.webp", None),
    ("limbo", "limbo", "Multiplicador Alvo", PLAYER_ART / "art/emerald/opt/model-limbo-768.webp", None),
    ("lunar-rabbit", "lunar-rabbit", "Coelho Lunar 3-4-3", PLAYER_ART / "art/lunar-rabbit/backdrop.webp", PLAYER_ART / "art/lunar-rabbit/idle.webp"),
    ("imperial-tiger", "imperial-tiger", "Tigre Imperial 3×3", PLAYER_ART / "art/imperial-tiger/backdrop.webp", PLAYER_ART / "art/imperial-tiger/idle.webp"),
    ("mines", "mines", "Campo de Cristais", PLAYER_ART / "art/emerald/portfolio/card-mines.jpg", None),
    ("wheel", "wheel", "Roda Esmeralda", PLAYER_ART / "art/emerald/portfolio/card-wheel.jpg", None),
    ("crash", "crash", "Trajetória Crash", PLAYER_ART / "art/emerald/portfolio/card-crash.jpg", None),
    ("jackpot", "jackpot", "Anel Simbólico", PLAYER_ART / "art/emerald/portfolio/card-jackpot.jpg", None),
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


def save_webp(img: Image.Image, dest: Path, size: tuple[int, int], quality: int = 85) -> dict:
    dest.parent.mkdir(parents=True, exist_ok=True)
    resized = img.resize(size, Image.Resampling.LANCZOS)
    resized.save(dest, format="WEBP", quality=quality, method=6)
    rel = dest.relative_to(OUT_ROOT / "public").as_posix()
    return {"path": f"/{rel}", "width": size[0], "height": size[1], "bytes": dest.stat().st_size, "sha256": sha256_file(dest)}


def compose_cover_4_5(bg_src: Path, fg_src: Path | None, target_w: int) -> Image.Image:
    """Normaliza capas 4:5 full-bleed sem faixas pretas e com vinheta no rodape para legenda HTML."""
    target_h = round(target_w * 5 / 4)
    with Image.open(bg_src) as raw_bg:
        canvas = ImageOps.fit(raw_bg.convert("RGBA"), (target_w, target_h), method=Image.Resampling.LANCZOS, centering=(0.5, 0.35))
    if fg_src is not None:
        with Image.open(fg_src) as raw_fg:
            fg = raw_fg.convert("RGBA")
            scale = min((target_w * 0.84) / fg.width, (target_h * 0.72) / fg.height)
            fg_resized = fg.resize((round(fg.width * scale), round(fg.height * scale)), Image.Resampling.LANCZOS)
            fx = (target_w - fg_resized.width) // 2
            fy = round(target_h * 0.08)
            glow = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
            gdraw = ImageDraw.Draw(glow)
            gdraw.ellipse((fx - 20, fy - 10, fx + fg_resized.width + 20, fy + fg_resized.height), fill=(16, 194, 122, 42))
            glow = glow.filter(ImageFilter.GaussianBlur(28))
            canvas = Image.alpha_composite(canvas, glow)
            canvas.alpha_composite(fg_resized, (fx, fy))
    shade = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shade)
    start_y = round(target_h * 0.62)
    for y in range(start_y, target_h):
        t = (y - start_y) / max(1, target_h - start_y)
        sdraw.line([(0, y), (target_w, y)], fill=(11, 20, 17, int(235 * (t ** 1.25))))
    return Image.alpha_composite(canvas, shade).convert("RGB")


def compose_hero_desktop(src: Path) -> Image.Image:
    """Enquadra trio em ~44-96% direita com 42% livres a esquerda, sem cortar chifres ou orelhas."""
    with Image.open(src) as raw:
        im = raw.convert("RGBA")
    canvas_w, canvas_h = 2560, 744
    scaled_w, scaled_h = 2080, round(im.height * (2080 / im.width))  # 2080x1160
    scaled = im.resize((scaled_w, scaled_h), Image.Resampling.LANCZOS)
    edge_px = [scaled.getpixel((4, y))[:3] for y in range(40, canvas_h, 24)]
    edge_col = tuple(sum(c[i] for c in edge_px) // len(edge_px) for i in range(3))
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (*edge_col, 255))
    paste_x = canvas_w - scaled_w  # 480 -> spear at 480 + 2080*0.447 = 1410 (~55%); shift slightly left via 2220
    scaled_w2 = 2280
    scaled_h2 = round(im.height * (scaled_w2 / im.width))  # 2280x1272
    scaled = im.resize((scaled_w2, scaled_h2), Image.Resampling.LANCZOS)
    paste_x = 280
    paste_y = -28
    feather = 380
    alpha = Image.new("L", scaled.size, 255)
    draw = ImageDraw.Draw(alpha)
    for x in range(feather):
        t = x / feather
        draw.line([(x, 0), (x, scaled_h2)], fill=int(255 * (t * t * (3 - 2 * t))))
    scaled.putalpha(alpha)
    canvas.alpha_composite(scaled, (paste_x, paste_y))
    return canvas.convert("RGB")


def compose_hero_mobile() -> Image.Image:
    """Composicao compacta 1080x760 com templo 18C e Touro Obsidiana canonico T4 na metade direita."""
    bg_path = PLAYER_ART / "art/auth-18c/backdrops/sanctuary-guardians-emerald.webp"
    bull_path = PLAYER_ART / "art/obsidian-bull-13d3/guardian-bull-idle.png"
    with Image.open(bg_path) as bg_raw, Image.open(bull_path) as bull_raw:
        bg = ImageOps.fit(bg_raw.convert("RGBA"), (1080, 760), method=Image.Resampling.LANCZOS, centering=(0.55, 0.45))
        shade = Image.new("RGBA", (1080, 760), (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shade)
        for x in range(680):
            t = 1.0 - (x / 680.0)
            sdraw.line([(x, 0), (x, 760)], fill=(11, 20, 17, int(238 * (t ** 1.15))))
        bg = Image.alpha_composite(bg, shade)
        glow = Image.new("RGBA", (1080, 760), (0, 0, 0, 0))
        gdraw = ImageDraw.Draw(glow)
        gdraw.ellipse((490, 70, 1060, 720), fill=(16, 194, 122, 46))
        glow = glow.filter(ImageFilter.GaussianBlur(48))
        bg = Image.alpha_composite(bg, glow)
        bull = bull_raw.convert("RGBA").resize((680, 680), Image.Resampling.LANCZOS)
        b_alpha = bull.getchannel("A")
        b_fade = Image.new("L", bull.size, 255)
        fdraw = ImageDraw.Draw(b_fade)
        for y in range(580, 680):
            fdraw.line([(0, y), (680, y)], fill=int(255 * ((680 - y) / 100.0)))
        bull.putalpha(ImageChops.multiply(b_alpha, b_fade))
        bg.alpha_composite(bull, (410, 70))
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
    for sub in ("covers", "references", "heroes"):
        (MASTERS_DIR / sub).mkdir(parents=True, exist_ok=True)
    brand_dir = OUT_ROOT / "public/art/brand"
    brand_dir.mkdir(parents=True, exist_ok=True)
    for name in ("logo_simbolo.svg", "logo_principal.svg"):
        shutil.copy2(PLAYER_ART / "brand" / name, brand_dir / name)

    manifest = {"mission": "20A.1", "brand": "Esmeralda Bet", "scope": "homologacao_privada_sintetica", "assets": [], "references": []}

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

    for slug, reg_id, title, bg_src, fg_src in EXISTING_COVERS:
        derivs = [save_webp(compose_cover_4_5(bg_src, fg_src, w), OUT_ROOT / "public/art/catalog" / slug / f"{w}.webp", (w, round(w * 5 / 4))) for w in (240, 480)]
        prov = bg_src.relative_to(PLAYER_ART).as_posix() + (f" + {fg_src.relative_to(PLAYER_ART).as_posix()}" if fg_src else "")
        manifest["assets"].append({
            "slug": slug, "registryId": reg_id, "title": title, "status": "ACTIVE_LOCAL_EXISTING_FULLBLEED_4_5", "embeddedTitle": False,
            "focalPoint": {"x": 0.5, "y": 0.4}, "license": "ORIGINAL_CORE_ZERO_APPROVED",
            "provenance": prov, "masterSha256": sha256_file(fg_src or bg_src),
            "masterDimensions": {"width": 480, "height": 600}, "derivatives": derivs,
        })

    for key, img, targets, fpt in [
        ("hero-desktop", compose_hero_desktop(resolve_hero_desktop()), [(1280, 372), (2560, 744)], {"x": 0.72, "y": 0.45}),
        ("hero-mobile", compose_hero_mobile(), [(390, 274), (768, 540), (1080, 760)], {"x": 0.72, "y": 0.35}),
    ]:
        master_hero = MASTERS_DIR / "heroes" / f"{key}.png"
        img.save(master_hero, format="PNG")
        derivs = [save_webp(img, OUT_ROOT / "public/art/editorial/home" / f"{key}-{sz[0]}.webp", sz, quality=86) for sz in targets]
        manifest["assets"].append({
            "slug": key, "registryId": key, "title": f"Banner Limpo ({key})", "status": "HERO_CLEAN", "embeddedTitle": False,
            "focalPoint": fpt, "license": "ORIGINAL_GENERATED_CLEAN_20A1",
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

    lines = ["{", f'  "mission": {json.dumps(manifest["mission"])},', f'  "brand": {json.dumps(manifest["brand"])},', f'  "scope": {json.dumps(manifest["scope"])},', '  "assets": [']
    for i, a in enumerate(manifest["assets"]):
        lines.append("    " + json.dumps(a, ensure_ascii=False) + ("," if i + 1 < len(manifest["assets"]) else ""))
    lines += ['  ],', '  "references": [']
    for i, r in enumerate(manifest["references"]):
        lines.append("    " + json.dumps(r, ensure_ascii=False) + ("," if i + 1 < len(manifest["references"]) else ""))
    lines += ["  ]", "}"]
    (OUT_ROOT / "asset-manifest.json").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"MANIFEST_20A1_OK assets={len(manifest['assets'])} refs={len(manifest['references'])}")


if __name__ == "__main__":
    main()
