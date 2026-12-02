"use client";

import { useEffect } from "react";

const INSPECT_MS = 8000;
const PORTAL_MS = 4500;

/** One shared ship inspects live notifications and collects them serially. */
export function ToastAbduction() {
  useEffect(() => {
    let stopped = false;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const flight = document.createElement("div");
    flight.className = "toast-flight";
    flight.setAttribute("aria-hidden", "true");
    flight.inert = true;
    const ship = document.createElement("img");
    ship.className = "toast-ship";
    ship.src = "/toast-saucer.svg";
    ship.alt = "";
    const portal = document.createElement("div");
    portal.className = "toast-portal";
    const beam = document.createElement("div");
    beam.className = "toast-beam";
    flight.append(ship, portal, beam);
    document.body.append(flight);

    const animations = new Set<Animation>();
    const animate = (node: HTMLElement, frames: Keyframe[], duration: number) => {
      const animation = node.animate(frames, { duration, easing: "ease-in-out", fill: "forwards" });
      animations.add(animation);
      return animation;
    };
    const clearAnimations = () => {
      animations.forEach(animation => animation.cancel());
      animations.clear();
    };
    const live = (node: HTMLElement) => node.isConnected && node.dataset.removed !== "true";
    const interacting = (node: HTMLElement) => {
      const stack = node.closest<HTMLElement>("[data-sonner-toaster]");
      return Boolean(stack?.matches(":hover, :focus-within")) || node.dataset.swiping === "true";
    };
    // Short waits allow immediate cancellation when the user closes a toast or reads it.
    const wait = async (ms: number, target?: HTMLElement) => {
      let elapsed = 0;
      while (!stopped && elapsed < ms) {
        if (target && (!live(target) || target.dataset.front !== "true" || interacting(target) || document.hidden)) return false;
        await new Promise(resolve => setTimeout(resolve, 100));
        elapsed += 100;
      }
      return !stopped && (!target || live(target));
    };
    const locate = (target: HTMLElement) => {
      const rect = target.getBoundingClientRect();
      Object.assign(flight.style, {
        left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
      });
    };
    const depart = async () => {
      if (stopped) return;
      const pose = getComputedStyle(ship);
      const transform = pose.transform;
      const opacity = pose.opacity;
      // Restore an interrupted card smoothly rather than snapping it back.
      const cards = Array.from(animations).filter(a => (a.effect as KeyframeEffect | null)?.target instanceof HTMLElement && ((a.effect as KeyframeEffect).target as HTMLElement).hasAttribute("data-sonner-toast"));
      const restores = cards.map(a => {
        const node = (a.effect as KeyframeEffect).target as HTMLElement;
        const style = getComputedStyle(node);
        return { node, opacity: style.opacity, translate: style.translate, scale: style.scale };
      });
      clearAnimations();
      for (const { node, opacity, translate, scale } of restores) {
        if (live(node)) animate(node, [{ opacity, translate, scale }, { opacity: 1, translate: "0 0", scale: "1" }], 650);
      }
      animate(ship, [
        { opacity, transform },
        { opacity: 0, transform: "translate(-70px, -70px)" },
      ], 2200);
      await wait(2200);
      clearAnimations();
      flight.style.opacity = "0";
    };
    const run = async () => {
      while (!stopped) {
        // Collect only the exposed card; never pull a card through the stack.
        const target = Array.from(document.querySelectorAll<HTMLElement>('[data-sonner-toast][data-mounted="true"][data-visible="true"][data-front="true"]'))
          .find(node => live(node) && node.dataset.type !== "loading" && !interacting(node)
            && node.querySelector<HTMLButtonElement>('[data-close-button]:not(:disabled)'));
        if (!target || document.hidden) { await wait(250); continue; }
        const close = target.querySelector<HTMLButtonElement>("[data-close-button]")!;
        if (motion.matches) {
          if (await wait(INSPECT_MS, target)) close.click();
          continue;
        }
        locate(target);
        flight.style.opacity = "1";
        // Arrive, circle gently, and pause above the message before opening the portal.
        animate(ship, [
          { transform: "translate(70px, -45px) rotate(-5deg)", opacity: 0 },
          { transform: "translate(25px, -15px) rotate(-2deg)", opacity: 1, offset: .25 },
          { transform: "translate(-35px, -8px) rotate(3deg)", opacity: 1, offset: .55 },
          { transform: "translate(20px, -20px) rotate(-2deg)", opacity: 1, offset: .8 },
          { transform: "translate(0, 0) rotate(0)", opacity: 1 },
        ], INSPECT_MS);
        if (!(await wait(INSPECT_MS, target))) {
          await depart(); continue;
        }
        // Re-align after any toast-stack movement during inspection.
        locate(target);
        animate(portal, [
          { opacity: 0, transform: "scaleX(.1)" },
          { opacity: 1, transform: "scaleX(1)", offset: .3 },
          { opacity: 1, transform: "scaleX(1)", offset: .8 },
          { opacity: 0, transform: "scaleX(.1)" },
        ], PORTAL_MS);
        animate(beam, [
          { opacity: 0, transform: "scaleY(0)" },
          { opacity: 1, transform: "scaleY(1)", offset: .3 },
          { opacity: 1, transform: "scaleY(1)", offset: .8 },
          { opacity: 0, transform: "scaleY(0)" },
        ], PORTAL_MS);
        // Animate the real card so a manually dismissed message never reappears as a copy.
        animate(target, [
          { opacity: 1, translate: "0 0", scale: "1", transformOrigin: "50% 0%" },
          { opacity: 1, translate: "0 0", scale: "1", offset: .3 },
          { opacity: 0, translate: "0 -55px", scale: ".04", offset: .85 },
          { opacity: 0, translate: "0 -55px", scale: ".04" },
        ], PORTAL_MS);
        if (await wait(PORTAL_MS, target)) {
          close.click();
          await wait(250); // Let Sonner unmount the collected card before releasing its animation.
        }
        await depart();
      }
    };
    void run();
    return () => { stopped = true; clearAnimations(); flight.remove(); };
  }, []);
  return null;
}
