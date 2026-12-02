"use client";

import { useId, useSyncExternalStore } from "react";
import Image from "next/image";
import { TokenXLM, TokenETH, TokenBTC, TokenUSDT, TokenPYUSD, TokenPAXG } from "@web3icons/react";
import styles from "./SolarOrbit.module.css";

function BenjiIcon() {
  return <Image src="/benji.svg" alt="" width={34} height={34} />;
}
const planets = [
  { name: "XLM", Icon: TokenXLM, variant: "mono", radius: 94, duration: 35, phase: .1, size: 28, tilt: -20, flattening: .67 },
  { name: "ETH", Icon: TokenETH, variant: "branded", radius: 124, duration: 46, phase: .58, size: 30, tilt: -18, flattening: .69 },
  { name: "BTC", Icon: TokenBTC, variant: "branded", radius: 158, duration: 59, phase: .85, size: 38, tilt: -16, flattening: .67 },
  { name: "USDT", Icon: TokenUSDT, variant: "branded", radius: 193, duration: 74, phase: .35, size: 29, tilt: -19, flattening: .66 },
  { name: "PYUSD", Icon: TokenPYUSD, variant: "branded", radius: 226, duration: 90, phase: .68, size: 32, tilt: -17, flattening: .68 },
  { name: "PAXG", Icon: TokenPAXG, variant: "branded", radius: 255, duration: 107, phase: .18, size: 30, tilt: -15, flattening: .67 },
  { name: "BENJI", Icon: BenjiIcon, variant: "branded", radius: 286, duration: 126, phase: .48, size: 34, tilt: -18, flattening: .68 },
] as const;

type Orbit = { radius: number; tilt: number; flattening: number };
function point(orbit: Orbit, angle: number) {
  const tilt = orbit.tilt * Math.PI / 180;
  const x = orbit.radius * Math.cos(angle);
  const y = orbit.radius * orbit.flattening * Math.sin(angle);
  return [320 + x * Math.cos(tilt) - y * Math.sin(tilt), 260 + x * Math.sin(tilt) + y * Math.cos(tilt)];
}
function orbitPath(orbit: Orbit) {
  const start = point(orbit, 0);
  const opposite = point(orbit, Math.PI);
  return `M ${start.join(" ")} A ${orbit.radius} ${orbit.radius * orbit.flattening} ${orbit.tilt} 1 1 ${opposite.join(" ")} A ${orbit.radius} ${orbit.radius * orbit.flattening} ${orbit.tilt} 1 1 ${start.join(" ")}`;
}
function subscribeMotion(callback: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const serverMotion = () => true;

export function SolarOrbit() {
  const id = useId().replaceAll(":", "");
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, serverMotion);
  return (
    <div className={styles.system}>
      <svg viewBox="0 0 640 520" className={styles.scene} role="img" aria-labelledby={`${id}-title`}
        onPointerEnter={event => { if (event.pointerType === "mouse") event.currentTarget.pauseAnimations(); }}
        onPointerLeave={event => event.currentTarget.unpauseAnimations()}>
        <title id={`${id}-title`}>Solar system of asset logos, each on its own orbit around Alien Protocol</title>
        <defs>
          <linearGradient id={`${id}-depth`} x1="0" y1="0" x2="0.15" y2="1">
            <stop offset="0%" stopColor="white" stopOpacity=".12" />
            <stop offset="55%" stopColor="white" stopOpacity=".24" />
            <stop offset="100%" stopColor="white" stopOpacity=".42" />
          </linearGradient>
        </defs>
        {planets.map(planet => <path key={planet.name} id={`${id}-${planet.name}`} d={orbitPath(planet)} stroke={`url(#${id}-depth)`} className={styles.track} />)}
        <image href="/Alien-Protocol_2.png" x="276" y="216" width="88" height="88" className={styles.sun} />
        {planets.map(planet => {
          const { name, Icon, variant, duration, phase, size } = planet;
          const position = point(planet, phase * Math.PI * 2);
          return <g key={`${name}-${reduced}`} transform={reduced ? `translate(${position.join(" ")})` : undefined}>
            {!reduced && <animateMotion dur={`${duration}s`} begin={`${-duration * phase}s`} repeatCount="indefinite" calcMode="paced" rotate="0">
              <mpath href={`#${id}-${name}`} />
            </animateMotion>}
            <g>
              {!reduced && <>
                <animateTransform attributeName="transform" type="scale" values="1;1.12;1;.84;1"
                  keyTimes="0;.25;.5;.75;1" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1;.4 0 .6 1;.4 0 .6 1"
                  dur={`${duration}s`} begin={`${-duration * phase}s`} repeatCount="indefinite" />
                <animate attributeName="opacity" values=".9;1;.9;.65;.9" dur={`${duration}s`}
                  begin={`${-duration * phase}s`} repeatCount="indefinite" />
              </>}
              <foreignObject x={-size / 2} y={-size / 2} width={size} height={size}>
                <div className={styles.coin} aria-label={name}>
                  <Icon size={size} variant={variant} className={styles.icon} />
                </div>
              </foreignObject>
            </g>
          </g>;
        })}
      </svg>
    </div>
  );
}
