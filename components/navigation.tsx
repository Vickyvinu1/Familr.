"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { HouseLineIcon } from "@phosphor-icons/react/dist/ssr/HouseLine";
import { PlusCircleIcon } from "@phosphor-icons/react/dist/ssr/PlusCircle";
import { UsersThreeIcon } from "@phosphor-icons/react/dist/ssr/UsersThree";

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
    </header>
  );
}

export function TabBar() {
  return (
    <nav className="tab-bar" aria-label="Main">
      <Links iconSize={24} />
    </nav>
  );
}
