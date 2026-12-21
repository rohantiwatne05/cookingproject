"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";

const links = [
  { label: "How it works", href: "/how-it-works" },
  { label: "Our services", href: "/services" },
  { label: "Food catalogue", href: "/menu" },
  { label: "Pricing", href: "/pricing" },
  { label: "About", href: "/about" },
  { label: "For cooks", href: "/become-a-cook" },
];

export function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    function closeMenu(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    window.addEventListener("keydown", closeMenu);
    return () => window.removeEventListener("keydown", closeMenu);
  }, [isOpen]);

  return (
    <header className="relative z-40 px-3 pt-3 sm:px-5">
      <div className="border-border/80 bg-card/90 mx-auto flex max-w-[1320px] items-center justify-between rounded-full border px-3 py-2 shadow-[0_12px_36px_rgba(46,40,42,0.07)] backdrop-blur-xl md:px-5">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5"
          aria-label="RasoiGo home"
        >
          <span className="bg-primary text-on-primary grid size-10 place-items-center rounded-full text-sm font-extrabold shadow-sm">
            R
          </span>
          <span className="text-xl font-extrabold tracking-[-0.06em]">
            rasoi<span className="text-accent">go</span>
          </span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-1 xl:flex"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-muted-foreground hover:bg-muted/70 hover:text-foreground rounded-full px-3 py-2 text-sm font-semibold transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          <Link
            href="/login"
            className="hover:bg-muted/70 rounded-full px-4 py-2.5 text-sm font-semibold transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="bg-primary text-on-primary group hover:bg-primary-deep inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5"
          >
            Find your cook
            <ArrowRight
              size={15}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </Link>
        </div>

        <button
          type="button"
          className="border-border hover:bg-muted/70 grid size-11 place-items-center rounded-full border transition-colors xl:hidden"
          aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={isOpen}
          aria-controls="mobile-navigation"
          onClick={() => setIsOpen((open) => !open)}
        >
          {isOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      {isOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="border-border bg-card absolute inset-x-3 top-full mt-2 flex flex-col gap-1 rounded-3xl border p-3 shadow-[0_24px_60px_rgba(46,40,42,0.14)] xl:hidden"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setIsOpen(false)}
              className="hover:bg-muted/70 rounded-2xl px-4 py-3 font-semibold transition-colors"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/login"
            onClick={() => setIsOpen(false)}
            className="hover:bg-muted/70 rounded-2xl px-4 py-3 font-semibold transition-colors"
          >
            Log in
          </Link>
          <Link
            href="/register"
            onClick={() => setIsOpen(false)}
            className="bg-primary text-on-primary mt-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-3 text-center font-bold"
          >
            Find your cook <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </nav>
      )}
    </header>
  );
}
