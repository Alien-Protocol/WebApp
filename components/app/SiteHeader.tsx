"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type NavLink = { href: string; label: string };
export function SiteHeader({ links, action, path }: { links: NavLink[]; action: ReactNode; path?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const active = (href: string) => path ? href === "/app" ? path === href : path.startsWith(href) : false;
  return <header className="fixed inset-x-0 top-0 z-50 border-b border-white/15 bg-black/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
    <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-3 sm:h-20 sm:gap-4 sm:px-6 lg:gap-6 lg:px-8">
      <Link href="/" aria-label="Alien Protocol home" className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/Alien-Protocol_2.png" alt="" width={36} height={36} className="site-brand-mark h-8 w-8 mix-blend-screen sm:h-10 sm:w-10" />
        <span className="hidden truncate font-orbitron text-sm font-extrabold uppercase tracking-[0.16em] shimmer-text sm:inline sm:text-base sm:tracking-[0.2em]">Alien Protocol</span>
      </Link>
      {links.length > 0 && <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center justify-center gap-5 xl:flex xl:gap-8">
        {links.map(item => <Link key={item.href} href={item.href} data-active={active(item.href)} className="nav-link">{item.label}</Link>)}
      </nav>}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {action}
        {links.length > 0 && <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild><Button type="button" variant="outline" size="icon" className="size-11 xl:hidden" aria-label={menuOpen ? "Close menu" : "Open menu"}><MenuIcon className="size-4" /></Button></SheetTrigger>
          <SheetContent side="right" className="w-[min(100%,20rem)] overflow-y-auto pt-[env(safe-area-inset-top)] p-0">
            <SheetHeader className="border-b border-white/10 px-4 py-5 text-left"><SheetTitle className="font-orbitron text-sm uppercase tracking-[0.18em]">Navigate</SheetTitle></SheetHeader>
            <nav aria-label="Mobile navigation" className="flex flex-col px-2 py-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {links.map(item => <Link key={item.href} href={item.href} data-active={active(item.href)} onClick={() => setMenuOpen(false)} className="nav-link !block px-3 py-3.5 text-base">{item.label}</Link>)}
            </nav>
          </SheetContent>
        </Sheet>}
      </div>
    </div>
  </header>;
}
