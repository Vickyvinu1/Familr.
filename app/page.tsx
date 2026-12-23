import Image from "next/image";
import Link from "next/link";
import { WelcomeForm } from "@/components/welcome-form";

export default function WelcomePage() {
  return (
    <div className="welcome">
      <div className="welcome-art">
        <Image
          src="/welcome.webp"
          alt="Illustration of two friends walking through a terracotta archway into a green Bengaluru park"
          fill
          priority
          // The picture is cropped to its left third, so it is drawn far wider than its box
          sizes="(min-width: 1024px) 2172px, 200vw"
        />
      </div>
      <div className="welcome-copy">
        <h1>What would make Bengaluru feel more like home?</h1>
        <p className="lede">Pick one thing you’d like back in your week, or a few. You can go alone, and you don’t need an account to look.</p>
        <WelcomeForm />
        <Link className="text-link" href="/start">Show me how familr works</Link>
      </div>
    </div>
  );
}
