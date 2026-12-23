import Image from "next/image";
import type { ReactNode } from "react";
import type { SceneName } from "@/lib/scenes";

/** An illustration beside words that already say what it shows, so it has no description of its own. */
export function Scene({ name, sizes = "(min-width: 768px) 24rem, 100vw", className = "", priority = false }: { name: SceneName; sizes?: string; className?: string; priority?: boolean }) {
  return <Image className={`scene ${className}`} src={`/scenes/${name}.webp`} alt="" width={1200} height={800} sizes={sizes} quality={90} priority={priority} />;
}

export function PageHead({ scene, title, children }: { scene: SceneName; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <Scene name={scene} sizes="(min-width: 768px) 26rem, 100vw" priority />
      <div className="page-head-words"><h1>{title}</h1>{children}</div>
    </header>
  );
}
