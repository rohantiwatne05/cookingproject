"use client";

import { useRef } from "react";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(SplitText, useGSAP);

type HeroSplitTextProps = {
  text: string;
  className?: string;
};

export function HeroSplitText({ text, className }: HeroSplitTextProps) {
  const wordRef = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const element = wordRef.current;
      if (!element) return;

      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const split = new SplitText(element, {
          type: "chars",
          tag: "span",
          charsClass: "hero-split-char",
          reduceWhiteSpace: false,
        });

        gsap.fromTo(
          split.chars,
          { opacity: 0.82 },
          {
            opacity: 1,
            duration: 0.45,
            stagger: 0.025,
            ease: "power2.out",
            clearProps: "opacity",
          },
        );

        return () => split.revert();
      });

      return () => media.revert();
    },
    { scope: wordRef },
  );

  return (
    <span ref={wordRef} aria-hidden="true" className={className}>
      {text}
    </span>
  );
}
