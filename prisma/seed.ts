import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Non-destructive seed/migration script for Engine v2:
 * - Preserves all existing Character & Move rows
 * - Adds structured Engine v2 `moveEffects`, `element`, `category`, `priority`, `target`
 *   to existing moves and upserts sample Pokémon-style moves.
 */
async function main() {
  const v2Moves = [
    {
      name: "Contorted Dodge",
      categories: ["target"],
      roles: ["support"],
      effects: ["buff"],
      affectedStats: [{ stat: "speed", amount: 25 }, { stat: "defense", amount: 15 }],
      affectedStats2: [],
      element: "normal",
      category: "STATUS",
      priority: 1,
      target: "SELF",
      moveEffects: [
        {
          type: "STAT_CHANGE",
          chance: 100,
          target: "SELF",
          statChanges: [
            { stat: "speed", stages: 1 },
            { stat: "defense", stages: 1 },
          ],
        },
      ],
      power: 0,
      accuracy: 100,
      healamount: 0,
      targetTypes: ["self"],
      duration: 1,
      moveType: "special",
      contact: false,
      relatedCharacters: ["7", "Gyutaro"],
      description: "Raises user's Speed and Defense by 1 stage with +1 priority.",
    },
    {
      name: "Cursed Blood Mist",
      categories: ["target"],
      roles: ["support"],
      effects: ["debuff"],
      affectedStats: [{ stat: "hp", amount: -15 }],
      affectedStats2: [],
      element: "dark",
      category: "STATUS",
      priority: 0,
      target: "ALL",
      moveEffects: [
        {
          type: "POISON",
          chance: 100,
          target: "TARGET",
        },
        {
          type: "STAT_CHANGE",
          chance: 100,
          target: "TARGET",
          statChanges: [{ stat: "attack", stages: -1 }],
        },
      ],
      power: 0,
      accuracy: 100,
      healamount: 0,
      targetTypes: ["all"],
      duration: 3,
      moveType: "special",
      contact: false,
      relatedCharacters: ["7", "Gyutaro"],
      description: "Poisons all opposing fighters and lowers their Attack by 1 stage.",
    },
    {
      name: "Compass Needle",
      categories: ["target"],
      roles: ["damage", "selfsupport"],
      effects: ["buff"],
      affectedStats: [],
      affectedStats2: [{ stat: "speed", amount: 15 }, { stat: "attack", amount: 15 }],
      element: "physical_force",
      category: "DAMAGE_STATUS",
      priority: 1,
      target: "SINGLE",
      moveEffects: [
        {
          type: "STAT_CHANGE",
          chance: 100,
          target: "SELF",
          statChanges: [
            { stat: "speed", stages: 1 },
            { stat: "attack", stages: 1 },
          ],
        },
      ],
      power: 60,
      accuracy: 100,
      healamount: 0,
      targetTypes: ["single"],
      duration: 2,
      moveType: "physical",
      contact: true,
      relatedCharacters: ["2", "Akaza"],
      description: "Strikes with +1 priority and raises Akaza's Attack and Speed by 1 stage.",
    },
    {
      name: "Hollow Purple",
      categories: ["target"],
      roles: ["damage"],
      effects: ["debuff"],
      affectedStats: [],
      affectedStats2: [],
      element: "void",
      category: "DAMAGE_STATUS",
      priority: 0,
      target: "SINGLE",
      moveEffects: [
        {
          type: "STAT_CHANGE",
          chance: 30,
          target: "TARGET",
          statChanges: [{ stat: "defense", stages: -1 }],
        },
      ],
      power: 110,
      accuracy: 90,
      healamount: 0,
      targetTypes: ["single"],
      duration: 1,
      moveType: "special",
      contact: false,
      relatedCharacters: ["1", "Satoru Gojo"],
      description: "Massive void blast with a 30% chance to lower target's Defense.",
    },
  ];

  for (const move of v2Moves) {
    const existing = await prisma.move.findFirst({
      where: { name: move.name },
    });

    if (existing) {
      await prisma.move.update({
        where: { id: existing.id },
        data: {
          element: move.element,
          category: move.category,
          priority: move.priority,
          target: move.target,
          moveEffects: move.moveEffects,
        },
      });
    } else {
      await prisma.move.create({ data: move });
    }
  }

  // Assign Intimidate to Gyutaro (preserving Demonic Regeneration as hidden)
  const gyutaro = await prisma.character.findFirst({ where: { name: "Gyutaro" } });
  if (gyutaro) {
    const prevAbilities = (gyutaro.abilities as Record<string, any>) || {};
    await prisma.character.update({
      where: { id: gyutaro.id },
      data: {
        abilities: {
          special: {
            id: "intimidate",
            name: "Intimidate",
            description: "Lowers all opposing active fighters' Attack by 1 stage on entry.",
          },
          hidden: prevAbilities.hidden ?? {
            id: "demonic_regeneration",
            name: "Demonic Regeneration",
            description: "Heals 10% HP every turn and nullifies poison effects on self.",
          },
        },
      },
    });
  }

  console.log("Engine v2 moves & Gyutaro Intimidate synced safely (existing data preserved).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
