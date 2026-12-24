// Hosts send portable image URLs. Each Android client renders its bundled copy.
const portraits: Record<"web" | "local", Record<string, string>> | undefined =
  process.env.NEXT_PUBLIC_FIGHTER_IMAGES ? JSON.parse(process.env.NEXT_PUBLIC_FIGHTER_IMAGES) : undefined;

export function portrait<T extends { name: string; image: string }>(fighter: T, source: "web" | "local"): T {
  const image = portraits?.[source][fighter.name];
  return image && image !== fighter.image ? { ...fighter, image } : fighter;
}
