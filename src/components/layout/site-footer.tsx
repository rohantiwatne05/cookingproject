import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="bg-primary-deep text-background relative mt-12 overflow-hidden">
      <div
        className="pointer-events-none absolute -top-32 right-[12%] size-72 rounded-full border border-white/10"
        aria-hidden="true"
      />
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-14 md:flex-row md:items-end md:justify-between md:px-8 md:py-16">
        <div className="max-w-sm">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="bg-primary-light grid size-10 place-items-center rounded-full text-sm font-extrabold">
              R
            </span>
            <span className="text-2xl font-extrabold tracking-[-0.06em]">
              rasoi<span className="text-saffron">go</span>
            </span>
          </Link>
          <p className="text-background/70 mt-4 text-sm leading-relaxed">
            Your home. Your kitchen. Your cook. Made for the way Pune eats at
            home.
          </p>
        </div>
        <div className="text-background/80 flex flex-wrap gap-x-6 gap-y-3 text-sm">
          <Link
            href="/how-it-works"
            className="hover:text-background transition-colors"
          >
            How it works
          </Link>
          <Link
            href="/services"
            className="hover:text-background transition-colors"
          >
            Services
          </Link>
          <Link
            href="/contact"
            className="hover:text-background transition-colors"
          >
            Contact
          </Link>
          <Link
            href="/become-a-cook"
            className="hover:text-background transition-colors"
          >
            Become a cook
          </Link>
        </div>
        <p className="text-background/60 text-xs">
          © {new Date().getFullYear()} RasoiGo · Pune, Maharashtra
        </p>
      </div>
    </footer>
  );
}
