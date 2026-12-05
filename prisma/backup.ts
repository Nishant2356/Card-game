import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();

async function main() {
  const characters = await prisma.character.findMany();
  const moves = await prisma.move.findMany();

  const outPath = path.join(process.cwd(), "prisma", "backup-db.json");
  fs.writeFileSync(outPath, JSON.stringify({ characters, moves }, null, 2));
  console.log(`Backed up ${characters.length} characters and ${moves.length} moves to ${outPath}`);
}

main()
  .catch((err) => {
    console.error("Backup failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
