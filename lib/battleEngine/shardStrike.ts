import type { BattleLogEntry } from "../../app/types";

import { drawBlue, drawRed, POLAR_FLIGHT, POLAR_BURST } from "./polarStrikes";
import { drawBlackFlash, FLASH_FLIGHT, FLASH_BURST } from "./blackFlash";
import { drawSeriousPunch, SERIOUS_FLIGHT, SERIOUS_BURST } from "./seriousPunch";
import { drawIceFan, FAN_FLIGHT, FAN_BURST } from "./iceFan";
import { drawSpiral, SPIRAL_FLIGHT, SPIRAL_BURST } from "./spiralSphere";
import { drawFireArrow, ARROW_FLIGHT, ARROW_BURST } from "./fireArrow";
import { drawPunch, PUNCH_FLIGHT, PUNCH_BURST } from "./giantPunch";

import { drawNova, NOVA_FLIGHT, NOVA_BURST } from "./violetNova";

import { drawAnnihilation, ANNIHILATION_FLIGHT, ANNIHILATION_BURST } from "./compassArt";

const strikes = {
  annihilation_type: { draw: drawAnnihilation, flight: ANNIHILATION_FLIGHT, burst: ANNIHILATION_BURST, recoil: 17 },
  lapse_blue: { draw: drawBlue, flight: POLAR_FLIGHT, burst: POLAR_BURST, recoil: -13 },
  reversal_red: { draw: drawRed, flight: POLAR_FLIGHT, burst: POLAR_BURST, recoil: 18 },
  black_flash: { draw: drawBlackFlash, flight: FLASH_FLIGHT, burst: FLASH_BURST, recoil: 17 },
  serious_punch: { draw: drawSeriousPunch, flight: SERIOUS_FLIGHT, burst: SERIOUS_BURST, recoil: 19 },
  ice_fan: { draw: drawIceFan, flight: FAN_FLIGHT, burst: FAN_BURST, recoil: 12 },
  spiral_sphere: { draw: drawSpiral, flight: SPIRAL_FLIGHT, burst: SPIRAL_BURST, recoil: 13 },
  fire_arrow: { draw: drawFireArrow, flight: ARROW_FLIGHT, burst: ARROW_BURST, recoil: 15 },
  giant_punch: { draw: drawPunch, flight: PUNCH_FLIGHT, burst: PUNCH_BURST, recoil: 16 },
  violet_nova: { draw: drawNova, flight: NOVA_FLIGHT, burst: NOVA_BURST, recoil: 12 },
};
const FLIGHT = 460;
const BURST = 520;
const TAU = 2 * Math.PI;

// The preceding log event supplies the flight time. Never extend a server round.
export function strikeCue(entry: BattleLogEntry | undefined) {
  if (!entry?.actorDeckid || entry.type !== "effect" ||
      (entry.sound !== "hit" && entry.sound !== "crit")) return;
  const target = entry.targetDeckids?.[0];
  if (!target || target === entry.actorDeckid) return;
  if (entry.substituteUpdate?.deckid !== target && !entry.hpUpdates?.some(h => h.deckid === target)) return;
  return { source: entry.actorDeckid, target, critical: entry.sound === "crit" };
}

export function queueStrike(canvas: HTMLCanvasElement | null, next: BattleLogEntry | undefined, untilHit: number) {
  const cue = strikeCue(next);
  if (!canvas || !cue || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const strike = next?.strikeAnimation ? strikes[next.strikeAnimation] : undefined;
  const flight = strike?.flight ?? FLIGHT;
  const impact = performance.now() + untilHit;
  let frame = 0;
  let recoil: Animation | undefined;
  const timer = window.setTimeout(() => {
    if (!canvas.isConnected || document.hidden || performance.now() >= impact) return;
    const slots = Array.from(canvas.parentElement!.querySelectorAll<HTMLElement>("[data-fighter]"));
    const from = slots.find(s => s.dataset.fighter === cue.source);
    const to = slots.find(s => s.dataset.fighter === cue.target);
    const ctx = canvas.getContext("2d");
    if (!from || !to || !ctx) return;
    const bounds = canvas.getBoundingClientRect();
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const x = a.left + a.width / 2 - bounds.left, y = a.top + a.height / 2 - bounds.top;
    const dx = b.left + b.width / 2 - bounds.left - x;
    const dy = b.top + b.height / 2 - bounds.top - y;
    const distance = Math.hypot(dx, dy);
    if (!distance || !bounds.width || !bounds.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(bounds.width * dpr);
    canvas.height = Math.ceil(bounds.height * dpr);
    const affinity = next?.effectiveness ?? 1;
    const intensity = affinity > 1 ? 1.24 : affinity < 1 ? .76 : 1;
    const size = intensity * Math.min(a.width, b.width, distance * 0.74, 215) * (cue.critical ? 1.22 : 1);
    const light = from.dataset.light || "#66ccff";
    const dark = from.dataset.dark || "#003366";
    const edge = affinity > 1 ? "#ffda62" : from.dataset.edge || light;
    const glow = from.dataset.glow || light;
    const angle = Math.atan2(dy, dx);
    const count = Math.round(intensity * (cue.critical ? 32 : 19));
    const clear = () => ctx.clearRect(0, 0, canvas.width, canvas.height);

    const draw = (now: number) => {
      clear();
      const elapsed = now - impact;
      if (elapsed >= (strike?.burst ?? BURST) || document.hidden || !canvas.isConnected) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (strike) {
        strike.draw(ctx, elapsed, distance, Math.min(a.width, b.width, distance * .72, 240), cue.critical, next?.shattersIce === true);
      } else if (elapsed < 0) {
        const t = Math.max(0, 1 + elapsed / FLIGHT);
        const charge = Math.min(1, t / 0.3);
        const travel = Math.pow(Math.max(0, (t - 0.3) / 0.7), 1.4);
        const head = distance * travel;
        const length = size * (0.32 + travel * 0.34) * charge;
        const width = size * (0.095 - travel * 0.04) * charge;
        ctx.globalAlpha = charge * (1 - travel);
        halo(ctx, size * 0.49, glow);
        for (let i = 0; i < 8; i++) {
          ctx.save();
          ctx.rotate(i * TAU / 8 + t * 1.7);
          ctx.translate(size * (0.37 - charge * 0.24), 0);
          facet(ctx, size * 0.13, size * 0.019, edge, light);
          ctx.restore();
        }
        ctx.globalAlpha = charge;
        ctx.translate(head, 0);
        // Tapered ribbons wind around a faceted, white-hot spine.
        const tail = Math.min(head, size * 1.55);
        if (tail > 0) {
          const paint = ctx.createLinearGradient(-tail, 0, 0, 0);
          paint.addColorStop(0, "transparent");
          paint.addColorStop(0.24, glow);
          paint.addColorStop(0.62, light);
          paint.addColorStop(1, "#fff");
          ctx.fillStyle = paint;
          ctx.shadowColor = light;
          ctx.shadowBlur = 6 * dpr;
          for (let i = -2; i <= 2; i++) {
            const bend = i * width * (1.25 + 0.65 * Math.sin(t * 7 + i * 0.35));
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.quadraticCurveTo(-tail * 0.55, bend + width * 0.45, -tail, -bend * 0.35);
            ctx.quadraticCurveTo(-tail * 0.55, bend - width * 0.45, 0, 0);
            ctx.fill();
          }
          ctx.shadowBlur = 0;
        }
        halo(ctx, size * 0.3, glow);
        ctx.shadowColor = light;
        ctx.shadowBlur = 12 * dpr;
        facet(ctx, length, width, dark, light);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(-length * 0.4, side * width * 1.3);
          ctx.rotate(-side * 0.23);
          facet(ctx, length * 0.6, width * 0.34, dark, edge);
          ctx.restore();
        }
      }
      if (elapsed >= 0) {
        if (!recoil && to.animate) {
          const push = (strike?.recoil ?? (cue.critical ? 12 : 7)) / distance;
          recoil = to.animate([
            { transform: "none" },
            { transform: `translate(${dx*push}px,${dy*push}px) scale(.97)`, filter: "brightness(1.65)", offset: 0.18 },
            { transform: `translate(${-dx*push/3}px,${-dy*push/3}px)`, offset: 0.5 },
            { transform: "none" },
          ], { duration: 300, easing: "ease-out" });
        }
        ctx.translate(distance, 0);
        if (!strike) burst(ctx, elapsed / BURST, size, count, light, edge, glow);
      }
      ctx.restore();
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
  }, Math.max(0, untilHit - flight));
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    recoil?.cancel();
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  };
}

function halo(ctx: CanvasRenderingContext2D, radius: number, color: string) {
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  fill.addColorStop(0, "white");
  fill.addColorStop(0.28, color);
  fill.addColorStop(1, "transparent");
  ctx.fillStyle = fill;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
}

function facet(ctx: CanvasRenderingContext2D, length: number, width: number, dark: string, light: string) {
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? light : dark;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-length * 0.71, side * width);
    ctx.lineTo(-length, 0);
    ctx.fill();
  }
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length * 0.71, -width * 0.35);
  ctx.lineTo(-length * 0.94, 0);
  ctx.lineTo(-length * 0.68, width * 0.15);
  ctx.fill();
}

function burst(ctx: CanvasRenderingContext2D, t: number, size: number, count: number,
               light: string, edge: string, glow: string) {
  const expansion = 1 - (1 - t) ** 3;
  ctx.globalAlpha = (1 - t) ** 2;
  halo(ctx, size * 0.74, glow);
  ctx.lineWidth = size * 0.027 * (1 - t);
  ctx.strokeStyle = light;
  ctx.beginPath();
  ctx.arc(0, 0, size * (0.12 + 0.5 * expansion), 0, TAU);
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.48);
  ctx.shadowColor = light;
  ctx.shadowBlur = 9;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(TAU / 4);
    facet(ctx, size * (i % 2 ? 0.36 : 0.75) * (1 - t) ** 3, size * 0.055 * (1 - t), light, "#fff");
  }
  ctx.restore();
  ctx.globalAlpha = 1 - t;
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.rotate(i * 2.4);
    const reach = size * (0.36 + (i * 0.37) % 0.56);
    ctx.translate(reach * expansion, 0);
    ctx.rotate(t * Math.sin(i) * 1.4);
    facet(ctx, reach * (1 - t) * (i % 3 ? 0.29 : 0.55),
      size * (i % 3 ? 0.012 : 0.033) * (1 - t), edge, light);
    ctx.restore();
  }
}
