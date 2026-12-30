/**
 * 雪が舞い落ちる演出。canvas 1枚で描くので DOM は増えない。
 * 操作を邪魔しないよう pointer-events: none、薄めの色で表示する。
 * prefers-reduced-motion では描画しない。タブが非表示の間も止める。
 */

import { useEffect, useRef } from "react";

interface SnowfallCanvasProps {
  /** 0..1。大きいほど雪の数が増える（表示中の最大値から決める） */
  intensity: number;
}

interface Flake {
  x: number;
  y: number;
  radius: number;
  speed: number;
  swayPhase: number;
  swayWidth: number;
  alpha: number;
}

const MAX_FLAKES = 90;

export function SnowfallCanvas({ intensity }: SnowfallCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    let width = 0;
    let height = 0;
    let raf = 0;
    let lastTime = performance.now();
    const flakes: Flake[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const spawn = (anywhere: boolean): Flake => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -6,
      radius: 1 + Math.random() * 2.6,
      speed: 22 + Math.random() * 46,
      swayPhase: Math.random() * Math.PI * 2,
      swayWidth: 8 + Math.random() * 22,
      alpha: 0.25 + Math.random() * 0.45,
    });

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (document.hidden) return;

      const target = Math.round(14 + Math.min(Math.max(intensityRef.current, 0), 1) * (MAX_FLAKES - 14));
      while (flakes.length < target) flakes.push(spawn(flakes.length === 0));
      if (flakes.length > target) flakes.length = target;

      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.swayPhase += dt * 0.9;
        const x = flake.x + Math.sin(flake.swayPhase) * flake.swayWidth * 0.35;
        if (flake.y > height + 8) Object.assign(flake, spawn(false));
        context.beginPath();
        context.arc(x, flake.y, flake.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(110, 160, 225, ${flake.alpha})`;
        context.fill();
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] h-full w-full"
    />
  );
}
