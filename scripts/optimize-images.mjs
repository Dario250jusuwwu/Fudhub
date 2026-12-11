// Converte imagens (PNG/JPG) para WebP optimizado para web/telemóvel.
// Uso: node scripts/optimize-images.mjs <pasta-origem> [pasta-destino=public/products]
import sharp from "sharp";
import { readdirSync, mkdirSync } from "node:fs";
import { join, parse } from "node:path";

const [src, dest = "public/products"] = process.argv.slice(2);
if (!src) { console.error("Indique a pasta de origem."); process.exit(1); }
mkdirSync(dest, { recursive: true });
for (const f of readdirSync(src).filter((x) => /\.(png|jpe?g)$/i.test(x))) {
  const name = parse(f).name.replace(/^fh-/, "");
  const isHero = name.startsWith("hero");
  const out = join(dest, `${name}.webp`);
  const info = await sharp(join(src, f))
    .resize({ width: isHero ? 1600 : 900, withoutEnlargement: true })
    .webp({ quality: isHero ? 76 : 74, effort: 6 })
    .toFile(out);
  console.log(out, Math.round(info.size / 1024) + " KB");
}
