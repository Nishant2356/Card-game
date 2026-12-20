"use client";

import { useEffect, useRef } from "react";
import type { FieldAnimation } from "@/app/types";
import { renderDomain, scenes } from "@/lib/battleEngine/domainArt";

type Domain = { effect: keyof typeof scenes; started?: number };

export function domainFor(name?: string) {
  const key = name?.trim().toLowerCase().replace(/[ -]+/g, "_");
  return key && Object.prototype.hasOwnProperty.call(scenes, key)
    ? key as keyof typeof scenes : undefined;
}

export function activeDomain(active: FieldAnimation[] = []): Domain | undefined {
  for (let i = active.length - 1; i >= 0; i--) {
    const effect = domainFor(active[i].name);
    if (effect) return { effect };
  }
}

export function DomainField({ effect, started }: Domain) {
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (back.current && front.current) return renderDomain(back.current, front.current, effect, started);
  }, [effect, started]);

  return <>
    <canvas aria-hidden="true" className="domain-layer" ref={back} />
    <canvas aria-hidden="true" className="domain-layer domain-trails" ref={front} />
  </>;
}
