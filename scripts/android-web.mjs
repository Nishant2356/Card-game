import { readFileSync, cpSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";


// Build a disposable Next project so mobile routes never alter the web build.
const stage = resolve(".android-web");
const marker = join(stage, ".generated");
if (existsSync(stage)) {
  if (!existsSync(marker)) throw Error("Refusing to overwrite an unknown .android-web directory");
  rmSync(stage, { recursive: true });
}
mkdirSync(stage);
writeFileSync(marker, "");
const omit = new Set(["api","admin-entry","generated","create-room-page","join-room-page","waiting-room"]);
for (const source of ["app","components","lib","hooks","context","public","socket-server/src",
  "prisma/backup-db.json","postcss.config.mjs","tsconfig.json","package.json"]) {
  cpSync(source, join(stage, source), { recursive: true,
    filter: path => ![...omit].some(dir => resolve(path) === resolve("app",dir))
  });
}
writeFileSync(join(stage,"next.config.mjs"), `export default {
  output: "export", trailingSlash: true, images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true }
};`);
// Only the staged database is changed. The website keeps its live artwork URLs.
const dbPath = join(stage, "prisma/backup-db.json");
const db = JSON.parse(readFileSync(dbPath, "utf8"));
const art = join(stage, "public/images/fighters");
mkdirSync(art, { recursive: true });
for (const fighter of db.characters) {
  const local = ["webp","png","jpg","jpeg","avif"].map(ext => fighter.id+"."+ext)
    .find(file => existsSync(join(art, file)));
  if (local) {
    fighter.image = "/images/fighters/"+local;
    continue;
  }
  if (fighter.image?.startsWith("/") && !fighter.image.startsWith("//") && existsSync(join(stage,"public",fighter.image))) continue;
  const color = /^#[a-f0-9]{6}$/i.test(fighter.theme?.primaryColor) ? fighter.theme.primaryColor : "#ff583d";
  const initials = fighter.name.split(/\s+/).map(word=>word[0]).join("").replace(/[^a-z]/gi,"").slice(0,2).toUpperCase();
  const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600">
    <defs><radialGradient id="glow" cy=".36"><stop stop-color="${color}"/><stop offset="1" stop-color="#101018"/></radialGradient></defs>
    <path fill="url(#glow)" d="M0 0H400V600H0Z"/>
    <path fill="#0d0b19" fill-opacity=".6" d="M0 330L280 0H200L0 200ZM0 600L400 120V260L80 600Z"/>
    <path fill="#15141b" stroke="${color}" stroke-width="6" d="M200 72L328 200 200 328 72 200Z"/>
    <text x="200" y="230" fill="white" font-family="sans-serif" font-weight="900" font-style="italic" text-anchor="middle" font-size="88">${initials || fighter.id}</text>
  </svg>`;
  writeFileSync(join(art, fighter.id+".svg"), badge);
  fighter.image = "/images/fighters/"+fighter.id+".svg";
}
writeFileSync(dbPath, JSON.stringify(db));
// localDb resolves its source from the build working directory.
const root = process.cwd();
process.chdir(stage);
const { getLocalCharacters, getRosterCharacters } = await import("../lib/localDb.ts");
for (const [name, data] of [["roster",getRosterCharacters()],["fighters",getLocalCharacters()]]) {
  writeFileSync(join(stage,"public",name+".json"), JSON.stringify(data));
}
process.chdir(root);
const result = spawnSync(process.execPath,[resolve("node_modules/next/dist/bin/next"),"build"], {
  cwd: stage, stdio:"inherit", env: { ...process.env, NEXT_PUBLIC_ANDROID:"1" }
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
for (const path of ["index.html","solo/index.html","solo/battle/index.html","guide/index.html",
  "winner-page/index.html","roster.json","fighters.json"]) {
  if (!existsSync(join(stage,"out",path))) throw Error("Missing Android asset " + path);
}
