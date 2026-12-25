import { ChefHat, CookingPot } from "lucide-react";

export function BrandMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-2 ${
        inverse ? "text-primary-foreground" : "text-primary"
      }`}
    >
      <span className="relative block size-10 shrink-0" aria-hidden="true">
        <ChefHat className="absolute top-0 left-2" size={24} strokeWidth={2} />
        <CookingPot
          className="absolute right-0 bottom-0"
          size={27}
          strokeWidth={2}
        />
      </span>
      <span className="text-xl font-extrabold tracking-[-0.06em]">
        Rasoi
        <span className={inverse ? "text-saffron" : "text-accent"}>Go</span>
      </span>
    </span>
  );
}
