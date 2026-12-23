"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChatsCircleIcon } from "@phosphor-icons/react/dist/ssr/ChatsCircle";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { HouseLineIcon } from "@phosphor-icons/react/dist/ssr/HouseLine";
import { PlusCircleIcon } from "@phosphor-icons/react/dist/ssr/PlusCircle";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { Avatar } from "./avatar";
import { useFamilr } from "./familr-provider";

const LINKS = [
  { href: "/home", label: "Home", Icon: HouseLineIcon },
  { href: "/explore", label: "Explore", Icon: CompassIcon },
  { href: "/create", label: "Create", Icon: PlusCircleIcon },
  { href: "/circles", label: "Circles", Icon: UsersThreeIcon },
  { href: "/community", label: "Community", Icon: ChatsCircleIcon },
];

/** Pages that belong to a tab without being in it */
const SECTIONS: Record<string, string[]> = { "/explore": ["/plans", "/nearby", "/places"], "/circles": ["/talk"], "/community": ["/community/", "/buddy"], "/create": ["/creator"] };

function Links({ iconSize }: { iconSize: number }) {
  const path = usePathname();
  return LINKS.map(({ href, label, Icon }) => {
    const current = path === href || SECTIONS[href]?.some((section) => path.startsWith(section));
    return (
      <Link key={href} href={href} aria-current={current ? "page" : undefined}>
        <Icon size={iconSize} weight={current ? "fill" : "regular"} aria-hidden="true" />
        {label}
      </Link>
    );
  });
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/" className="logo" aria-label="familr, start page">
        <Image src="/logo.svg" alt="" width={116} height={35} priority unoptimized />
      </Link>
      <nav className="top-nav" aria-label="Main">
        <Links iconSize={20} />
      </nav>
      <SignIn />
    </header>
  );
}

/** The demo has no accounts, and asks for a name when it first needs one. */
function SignIn() {
  const { state, actions, meta } = useFamilr();
  const mine = ["/journey", "/rewards"].includes(usePathname());
  if (!meta.ready) return null;
  if (state.member) return <Link className="button button-quiet profile" href="/journey" aria-current={mine ? "page" : undefined} aria-label={`${state.member.name}, my journey`}><Avatar name={state.member.name} id="you" /><span className="profile-name">{state.member.name}</span></Link>;
  if (!meta.live) return null;
  if (state.account) return <Link className="button button-quiet" href="/home#account">Account</Link>;
  return <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button>;
}

export function TabBar() {
  return (
    <nav className="tab-bar" aria-label="Main">
      <Links iconSize={24} />
    </nav>
  );
}
