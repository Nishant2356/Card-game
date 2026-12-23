import { memo, useId, useState, type CSSProperties } from "react";
import styles from "./FrozenLotuses.module.css";

type Props = { until?: number; position: "top" | "bottom" };

// Layer a wide fan behind the upright petals and fold the front row outward.
const petals = [
  [-78,.94], [78,.94], [-51,.99], [51,.99], [-26,1.06], [26,1.06], [0,1.16],
  [-66,.76], [66,.76], [-33,.84], [33,.84], [0,.76],
  [-98,.63], [98,.63], [-61,.53], [61,.53], [0,.45],
];

export const FrozenLotuses = memo(function FrozenLotuses({ until, position }: Props) {
  const id = useId().replace(/:/g, "");
  // Keep the last bloom mounted only for its short exit transition.
  const [last, setLast] = useState(until);
  if (until && until !== last) setLast(until);
  if (!until && !last) return null;
  const petal = id + "-petal";
  const bloom = id + "-bloom";
  return <div key={last} aria-hidden="true" className={styles.garden}
    data-position={position} data-melting={!until}
    onAnimationEnd={e => {
      if (!until && e.target === e.currentTarget) setLast(undefined);
    }}>
    <svg width="0" height="0" className={styles.defs}>
      <defs>
        <linearGradient id={id+"-ice"} x2="0" y2="1">
          <stop stopColor="#fff"/>
          <stop offset=".26" stopColor="#a9faff"/>
          <stop offset=".66" stopColor="#36baff"/>
          <stop offset="1" stopColor="#4934c0"/>
        </linearGradient>
        <g id={petal}>
          <path d="M0 0 Q-30 -21 0 -58 Q30 -21 0 0Z" fill={`url(#${id}-ice)`} stroke="#ceffff" strokeWidth="1.35"/>
          <path d="M0 -56 L-10 -22 L0 -5 L-4 -23Z" fill="#fff" opacity=".88"/>
          <path d="M0 -53 L11 -22 L0 -2 L5 -21Z" fill="#4748d6" opacity=".56"/>
          <path d="M0 -3 L-2 -22 L0 -42 L2 -22Z" fill="#d4ffff"/>
        </g>
        <g id={bloom}>
          {petals.map(([a,s],i) => <use key={i} href={"#"+petal}
            transform={`translate(0 ${i>11 ? 3 : 0}) rotate(${a}) scale(${s})`}/>)}
          <path d="M-23 0 L-5 -3 L0 -18 L5 -3 L23 0 L4 3 L0 10 L-4 3Z" fill="#fff"/>
          <circle r="4" fill="#fff7bc"/>
        </g>
      </defs>
    </svg>
    <div className={styles.frost}/>
    {[-1,0,1].map(side => <div className={styles.pool} data-site={side} key={side}>
      <i/><i/>
      <svg viewBox="-62 -73 124 93" className={styles.flower}>
        <use href={"#"+bloom}/>
      </svg>
    </div>)}
    {Array.from({length: 22}, (_,i) => <span key={i} className={styles.flake}
      style={{
        left: (2 + (i*37)%96)+"%", top: (8+(i*53)%83)+"%",
        "--speed": (3+(i%6)*.54)+"s", "--delay": (-i*.89)+"s",
        "--size": (i%4 === 0 ? 10 : i%3 === 0 ? 6 : 3)+"px",
      } as CSSProperties}/>)}
  </div>;
});
