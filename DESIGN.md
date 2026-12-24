# monopo saigon — Style Reference
> Liquid iridescence behind editorial silence — a monochrome editorial gallery floating on molten light.

**Theme:** light

Source measurements are normalized; roles and recommendations are interpreted. Font summary lists are independent, not paired by position. HTML examples are reconstructions, not source components.

Monopo Saigon runs on radical monochrome discipline: pure black and white with whisper-thin grays, wrapped around massive Roobert typography that breathes across full-bleed canvases. The signature contrast lives between austere editorial restraint (sharp 0px corners on navigation and text links, generous whitespace, 4px-based rhythm) and a single expressive gesture — full-pill 75px-radius buttons that float like liquid over imagery. Hero environments lean into iridescent, fluid, chromatic atmospheres (greens dissolving into amber into deep oxblood) while the interface itself never picks up a hue, creating the feeling of a black-and-white editorial gallery floating on a river of liquid light. Type sets the temperature: weight 300 at 78px whispers, weight 400 at 225px fills the viewport, and weight 400 at 11px labels everything else with confident minimalism. Motion is expressive but patient — cubic-bezier(0.19, 1, 0.22, 1) ease curves stretching up to 1.25s transform transitions, letting elements glide rather than snap.

## Tokens — Colors

| Name | Value | Token | Role |
|------|-------|-------|------|
| Obsidian | `#000000` | `--color-obsidian` | Primary text, SVG strokes, overlay fills — pure black carries all foreground information and graphic marks |
| Paper | `#ffffff` | `--color-paper` | Light text on dark surfaces, inverse labels, and high-contrast captions. Do not promote it to the primary CTA color |
| Inkstone | `#181818` | `--color-inkstone` | Footer body copy and secondary headings — softened black for long-form reading blocks |
| Felt Gray | `#6d6d6d` | `--color-felt-gray` | Muted helper text, address blocks, legal copy — quiet annotations that recede without disappearing |
| Slate Pill | `#636363` | `--color-slate-pill` | Filled neutral button background — the only solid fill used for actions like Accept |
| Ash Mist | `#9a9a9a` | `--color-ash-mist` | Mid-tone neutral for disabled or low-contrast surfaces in the surface stack |
| Pewter | `#808080` | `--color-pewter` | Secondary mid-tone neutral for hover or muted state layers |
| Iridescent Fade | `linear-gradient(90deg, rgb(160, 224, 171), rgb(255, 172, 46) 50%, rgb(165, 45, 37))` | `--color-iridescent-fade` | Chromatic accent appearing only inside the hero gradient wash — molten oxblood anchor of the iridescent atmosphere, not used in interface controls |

## Tokens — Typography

### Roobert — Primary typeface (substitute: Inter)
- **Weights:** 300, 400, 600
- **Sizes:** 11px, 12px, 16px, 18px, 29px, 30px, 39px, 45px, 54px, 78px, 94px, 225px
- **Line height:** 0.70–2.34 (tight 0.70–0.76 on display sizes, generous 1.58 on body)

### Raleway — Heading accent (used sparingly)
- **Weights:** 400
- **Sizes:** 54px
- **Line height:** 1.39

## Tokens — Spacing & Shapes

**Base unit:** 4px · **Density:** spacious · **Page max-width:** 1078px · **Section gap:** 46px · **Card padding:** 34px · **Element gap:** 14px

| Element | Border Radius |
|---------|---------------|
| tags | 75px |
| cards | 0px |
| images | 0px |
| inputs | 0px |
| buttons | 75px |

## Do's and Don'ts

- Set display headlines generously and let them breathe — never crowd them.
- Use `75px` pill radius **exclusively** for buttons and tags; keep all cards, images, and inputs at sharp `0px` corners.
- Reserve color for the single iridescent hero backdrop — keep all interface text, borders, and fills strictly in the black/white/gray scale.
- Never use `box-shadow` elevation; rely on color inversion (white to black bands) and hairline `1px` borders.
- Apply `cubic-bezier(0.19, 1, 0.22, 1)` easing on transform, opacity, and border transitions (0.8s–1.25s).
