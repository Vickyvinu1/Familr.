"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { HouseLineIcon } from "@phosphor-icons/react/dist/ssr/HouseLine";
import { PlusCircleIcon } from "@phosphor-icons/react/dist/ssr/PlusCircle";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";
import { useFamilr } from "./familr-provider";

const LINKS = [
  { href: "/home", label: "Home", Icon: HouseLineIcon },
  { href: "/explore", label: "Explore", Icon: CompassIcon },
  { href: "/create", label: "Create", Icon: PlusCircleIcon },
  { href: "/circles", label: "Circles", Icon: UsersThreeIcon },
];

function Links({ iconSize }: { iconSize: number }) {
  const path = usePathname();
  return LINKS.map(({ href, label, Icon }) => {
    const current = path === href || (href === "/explore" && path.startsWith("/plans"));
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

/** Real accounts only. The demo asks for a name when it first needs one. */
function SignIn() {
  const { state, actions, meta } = useFamilr();
  if (!meta.live || !meta.ready) return null;
  if (state.account) return <Link className="button button-quiet" href="/home#account">{state.member?.name ?? "Account"}</Link>;
  return <button type="button" className="button button-outline" onClick={actions.signIn}>Sign in</button>;
}

export function TabBar() {
  return (
    <nav className="tab-bar" aria-label="Main">
      <Links iconSize={24} />
    </nav>
  );
}
