---
name: react-bits
description: Select, adapt, and verify React Bits components and animations in the RasoiGo website
argument-hint: "[component, animation, or page]"
user-invocable: true
---

# React Bits for RasoiGo

Use this skill when the user asks to find, install, adapt, or review a component,
animation, or background from [React Bits](https://github.com/DavidHDev/react-bits).
Treat React Bits as an optional source of UI components, not as a replacement for
RasoiGo's existing design system.

## Before choosing a component

1. Read the repository's `package.json`, the target page and nearby components,
   existing design tokens, and the relevant installed Next.js guide under
   `node_modules/next/dist/docs/`.
2. Check the current React Bits component documentation and its dependencies.
   The upstream project includes Vite demos and multiple React/CSS/Tailwind
   flavors; do not assume its demo setup matches this Next.js app.
3. Prefer a small, purposeful effect that supports the content or primary
   action. Keep RasoiGo warm, readable, fast, and consistent with its existing
   colors, typography, and spacing. Avoid decorative effects that compete with
   food, booking details, or calls to action.
4. Do not install the whole React Bits repository or add a new animation
   dependency until the selected component requires it. Use the existing
   `pnpm` workflow and add only the required component files and dependencies.
   This project has no `components.json` by default; do not assume a shadcn
   registry is configured. Follow the official installation guide and explain
   any registry setup that is needed.

## Integrating into Next.js

- Use the component's TypeScript flavor when available and adapt imports,
  styles, and asset paths to the existing project structure.
- Keep server-rendered composition server-side. Add a client boundary only
  when the selected effect needs browser APIs, event handling, or React state.
- Make initial server and client output deterministic to avoid hydration
  mismatches. Do not read browser-only state during the initial render.
- Preserve the existing Tailwind/CSS conventions. Do not introduce a Vite
  config, aliases, or global styles from the demo app.
- Retain required component styles and helpers; remove unrelated demo code and
  avoid broad refactors.

## Motion, accessibility, and performance

- Respect `prefers-reduced-motion`; provide a static or reduced-motion
  alternative when animation is nonessential.
- Keep controls keyboard-operable, focus-visible, and screen-reader labelled.
  Never communicate state or instructions through motion or color alone.
- Do not block interaction, delay a booking action, or place high-motion
  effects behind important text. Test touch and keyboard use; hover must not be
  required.
- Check mobile and desktop layouts, reduced-motion behavior, layout shift, and
  runtime errors. Avoid large WebGL/canvas effects on content-heavy or
  low-powered/mobile views unless specifically requested.

## License and attribution

React Bits is published under the MIT + Commons Clause license. Its license
allows use in an application, website, or product, but restricts selling,
sublicensing, or redistributing the components themselves as standalone
components, bundles, or ports. Follow the current upstream
[license](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) and
preserve applicable license and attribution notices when incorporating
substantial upstream code. Do not copy upstream component source into this
skill; use the official component documentation or registry for the selected
component.

## Verification

Run the narrow tests for the changed page/component, then the configured
lint, type-check, and production build. If browser tools are available, verify
the effect at a small mobile viewport and desktop, including reduced motion,
keyboard access, and any loading or error state affected by the change.
