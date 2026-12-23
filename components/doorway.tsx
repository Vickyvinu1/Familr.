import type { Interest, OutingScene } from "@/lib/domain/types";

type SceneName = Interest | OutingScene;
type Props = { scene: SceneName; time: string; className?: string };

const ARCH = "M0 340V150a150 150 0 0 1 300 0v190Z";
const OPENING = "M24 340V150a126 126 0 0 1 252 0v190Z";

function skyAt(hour: number): string {
  if (hour < 10) return "#F5E6B8";
  if (hour < 16) return "#EAF0E4";
  return "#F5D8C7";
}

/** The logo’s arch with a scene inside. The sun sits where it would be at that time of day. */
export function Doorway({ scene, time, className }: Props) {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const hour = hours + minutes / 60;
  const day = Math.min(1, Math.max(0, (hour - 6) / 13));
  const sunX = Math.round(76 + day * 148);
  const sunY = Math.round(196 - Math.sin(day * Math.PI) * 118);
  const clip = `opening-${scene}-${time.replace(":", "")}`;
  return (
    <svg className={className} viewBox="0 0 300 340" aria-hidden="true" focusable="false">
      <clipPath id={clip}><path d={OPENING} /></clipPath>
      <path d={ARCH} fill="#BF5029" />
      <g clipPath={`url(#${clip})`}>
        <rect width="300" height="340" fill={skyAt(hour)} />
        <circle cx={sunX} cy={sunY} r="24" fill={hour < 16 ? "#F2B85E" : "#E08A4B"} />
        <path d="M0 226c40-26 78-22 112-8 44 18 96 8 188-22v144H0Z" fill="#A9BF9B" />
        <path d="M0 254c56-22 108-10 156-2 52 8 92 2 144-16v104H0Z" fill="#6E8F63" />
        <Scene name={scene} />
      </g>
    </svg>
  );
}

function Scene({ name }: { name: SceneName }) {
  switch (name) {
    case "badminton":
      return (
        <g>
          <path d="M40 340 84 268h136l44 72Z" fill="#F8F6F1" />
          <path d="M66 304h176" stroke="#6E8F63" strokeWidth="3" />
          <path d="M58 226v60M246 226v60" stroke="#292B27" strokeWidth="5" strokeLinecap="round" />
          <path d="M58 230h188v26H58Z" fill="#FFFDF9" fillOpacity=".85" stroke="#292B27" strokeWidth="2" />
          <path d="M82 230v26M106 230v26M130 230v26M154 230v26M178 230v26M202 230v26M226 230v26M58 243h188" stroke="#292B27" strokeWidth="1" />
          <g transform="rotate(28 176 176)">
            <path d="m164 150 6 26h12l6-26Z" fill="#FFFDF9" stroke="#292B27" strokeWidth="2" strokeLinejoin="round" />
            <path d="M168 176a8 8 0 0 0 16 0Z" fill="#BF5029" />
          </g>
        </g>
      );
    case "food":
      return (
        <g>
          <path d="M0 282h300v58H0Z" fill="#203F2B" />
          <ellipse cx="128" cy="286" rx="74" ry="17" fill="#FFFDF9" />
          <ellipse cx="128" cy="283" rx="58" ry="11" fill="#DCE8D9" />
          <path d="M76 281c22-20 82-24 106-3-28 9-78 11-106 3Z" fill="#D9903D" />
          <path d="M80 280c24-11 74-14 98-2" fill="none" stroke="#B66F25" strokeWidth="3" strokeLinecap="round" />
          <Tumbler />
        </g>
      );
    case "coffee":
      return (
        <g>
          <path d="M0 282h300v58H0Z" fill="#203F2B" />
          <ellipse cx="150" cy="290" rx="62" ry="13" fill="#C9CEC8" />
          <ellipse cx="150" cy="287" rx="48" ry="8" fill="#EDEFEA" />
          <g transform="translate(-226 -190) scale(1.65)"><Tumbler /></g>
        </g>
      );
    case "thali":
      return (
        <g>
          <path d="M0 262h300v78H0Z" fill="#203F2B" />
          <ellipse cx="150" cy="290" rx="112" ry="30" fill="#C9CEC8" />
          <ellipse cx="150" cy="287" rx="100" ry="24" fill="#EDEFEA" />
          <path d="M118 294c4-22 58-22 64 0-18 9-48 9-64 0Z" fill="#FFFDF9" stroke="#DEDCD4" strokeWidth="2" />
          <g stroke="#C9CEC8" strokeWidth="3">
            <ellipse cx="88" cy="280" rx="20" ry="9" fill="#D9903D" />
            <ellipse cx="150" cy="271" rx="20" ry="8" fill="#6E8F63" />
            <ellipse cx="212" cy="280" rx="20" ry="9" fill="#BF5029" />
          </g>
        </g>
      );
    case "wall":
      return (
        <g>
          <path d="M96 200h180v110H96Z" fill="#F0ECE3" />
          <path d="M96 228h180M96 256h180M96 284h180M140 200v28M200 200v28M118 228v28M178 228v28M238 228v28M140 256v28M200 256v28M118 284v26M178 284v26M238 284v26" stroke="#C9BFA8" strokeWidth="3" />
          <path d="M0 308h300v32H0Z" fill="#315C4C" />
          <path d="m58 304 22-46" stroke="#5B4030" strokeWidth="6" strokeLinecap="round" />
          <ellipse cx="91" cy="234" rx="19" ry="27" transform="rotate(26 91 234)" fill="#FFFDF9" stroke="#292B27" strokeWidth="4" />
          <path d="m78 226 28 14M74 238l26 14M86 214l24 12M96 212l-20 42M106 222l-18 36" stroke="#292B27" strokeWidth="1" />
        </g>
      );
    case "puzzle":
      return (
        <g>
          <path d="M0 262h300v78H0Z" fill="#203F2B" />
          <path d="M62 304 88 270h96l8 34Z" fill="#FFFDF9" />
          <path d="M104 304l10-34M148 304l2-34M74 288h114" stroke="#A9BF9B" strokeWidth="3" />
          <path d="M66 300 78 285h40l-5 17Z" fill="#6E8F63" />
          <path d="M152 286h34l4 16h-38Z" fill="#FFD29B" />
          <path d="m206 278 26-6 6 12-8 4 6 10-26 6-5-11 7-4Z" fill="#BF5029" />
        </g>
      );
    case "walks":
      return (
        <g>
          <path d="M112 340c8-34 70-34 62-58-4-14-34-14-28-28 26 6 60 10 58 32-2 24-42 28-40 54Z" fill="#F8F6F1" />
          <path d="M214 306c4-40 2-62-6-92M212 246c12-16 26-22 40-28M208 232c-12-14-26-20-40-24" stroke="#5B4030" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M132 206c-4-22 22-34 40-28 10-24 48-24 60-6 24-6 48 12 42 32-40 14-104 14-142 2Z" fill="#315C4C" />
          <path d="M156 190c16-12 34-10 44-2 16-10 34-6 44 6" stroke="#6E8F63" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M40 300c10-22 26-22 32 0M60 304c10-28 30-26 36 0" fill="#315C4C" />
        </g>
      );
    case "games":
      return (
        <g>
          <path d="M0 292h300v48H0Z" fill="#203F2B" />
          <path d="m66 290 30-34h122l30 34Z" fill="#FFFDF9" />
          <path d="m82 290 26-34h18l-14 34ZM142 290l4-34h18l6 34ZM202 290l-20-34h18l28 34Z" fill="#DCE8D9" />
          <g fill="#BF5029"><circle cx="122" cy="226" r="11" /><path d="M108 268c2-20 8-28 14-28s12 8 14 28Z" /></g>
          <g fill="#315C4C"><circle cx="188" cy="232" r="11" /><path d="M174 276c2-20 8-28 14-28s12 8 14 28Z" /></g>
        </g>
      );
  }
}

function Tumbler() {
  return (
    <>
      <path d="m208 238 5 48h30l5-48Z" fill="#C9CEC8" />
      <ellipse cx="228" cy="238" rx="20" ry="5" fill="#6B4226" />
      <path d="M203 236h50" stroke="#EDEFEA" strokeWidth="4" strokeLinecap="round" />
      <path d="M220 222c-7-9 7-13 0-23M236 222c-7-9 7-13 0-23" stroke="#FFFDF9" strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  );
}
