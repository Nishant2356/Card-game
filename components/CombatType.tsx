import { Brain, Flame, Dumbbell, Eye, Swords, Heart, Crown, Sparkles } from "lucide-react";
import { combatTypes, matchup, strengths, type CombatType } from "@/socket-server/src/battleEngine/combatTypes";

const symbols = { Psyche: Brain, Chaos: Flame, Might: Dumbbell, Instinct: Eye, Technique: Swords, Resolve: Heart, Dominion: Crown, Divine: Sparkles };

export function TypeBadge({ value, compact = false }: { value?: CombatType; compact?: boolean }) {
  if (!value) return null;
  const Icon = symbols[value];
  if (!Icon) return null;
  return <span className="type-badge" data-combat={value} title={value} aria-label={value}>
    <Icon size={13} strokeWidth={2.5}/>{!compact && value}
  </span>;
}

export function TypeMatchups({ value }: { value?: CombatType }) {
  if (!value) return null;
  return <div className="type-matchups">
    <div>Type <TypeBadge value={value}/></div>
    <div>Resists {strengths[value].map(t => <TypeBadge key={t} value={t}/>)}</div>
    <div>Weak to {combatTypes.filter(t => matchup(t,value)>1).map(t => <TypeBadge key={t} value={t}/>)}</div>
  </div>;
}
