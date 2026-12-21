export default function AdminLoading() {
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading admin portal"
      className="bg-background portal-wash min-h-screen"
    >
      <header className="border-border/80 bg-card border-b px-4 py-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div className="bg-muted h-7 w-24 animate-pulse rounded-full" />
          <div className="bg-muted h-8 w-20 animate-pulse rounded-full" />
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 sm:py-8 lg:grid-cols-[224px_minmax(0,1fr)] lg:gap-8 lg:px-8 lg:py-10">
        <nav
          aria-label="Loading admin navigation"
          className="grid grid-cols-2 gap-2 lg:hidden"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((item) => (
            <div
              key={item}
              className="bg-muted h-11 animate-pulse rounded-full"
            />
          ))}
        </nav>
        <aside className="border-border bg-card hidden rounded-3xl border p-4 lg:block">
          <div className="bg-muted h-10 w-full animate-pulse rounded-xl" />
          <div className="mt-4 space-y-2">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="bg-muted h-11 animate-pulse rounded-xl"
              />
            ))}
          </div>
        </aside>
        <section className="border-border/80 bg-card min-h-[560px] rounded-[2rem] border p-5 sm:p-8 lg:p-10">
          <div className="bg-muted h-4 w-32 animate-pulse rounded-full" />
          <div className="bg-muted mt-5 h-12 max-w-sm animate-pulse rounded-xl" />
          <div className="bg-muted mt-4 h-16 max-w-2xl animate-pulse rounded-xl" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="bg-muted h-36 animate-pulse rounded-2xl"
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
