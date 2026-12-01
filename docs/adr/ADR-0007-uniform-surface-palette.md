# ADR-0007: Uniform surface palette (host-matched) with a fixed dark inset and separators

- **Status:** Accepted (2026-12-01) · Supersedes the withdrawn "fixed #1d1d1d everywhere" experiment from the same day (never committed) · Amended the same day: the address input and separators were carved back out of the uniform rule
- **Context:** Originally the panel layered three background shades (page
  `#232323`, toolbars `#2b2b2b`, input `#1d1d1d`) re-skinned from the host
  theme (`appSkinInfo`). During design review the layered look was rejected,
  then the review itself was refined in two rounds:
  1. host-theme matching **stays** (the "freeze everything at #1d1d1d"
     experiment was withdrawn), but all surfaces share one background;
  2. the separators had drifted lighter than intended — the themed border
     `rgba(255,255,255,0.10)` blended over the Premiere panel color measured
     `#343434` instead of the designed dark `#0e0e0e`, and the address input
     had lost its original darker fill (git history: `#1d1d1d` since 0.1.0,
     never `#000000`).
- **Decision:**
  1. **Uniform rule:** the toolbar strips and the start page share **one
     background with the panel** — `applyHostTheme()` maps the host's
     `panelBackgroundColor` (sRGB preferred) onto `--bg` and `--bg-toolbar`
     uniformly, live on `ThemeColorChanged`; text/dim tones derive from the
     skin's luminance.
  2. **Fixed dark chrome (host-independent):** the **address input is a black
     inset (`#000000`)** (set at the final design pass, replacing the original
     `#1d1d1d`; its text is pinned to `#d0d0d0` so light host themes stay
     legible), its **outline is fixed `#303030`** (`#4b4b4b` on hover, a 2 px
     accent ring on focus), and **all separators use fixed `#0e0e0e`**
     (`--border` is no longer derived from the skin).
- **Rationale:**
  - Layered toolbar shades visually fragmented a panel that is only ~400 px
    wide; one surface reads as one tool — that part of the review stands.
  - The input is an *inset control*, not a surface: a constant black fill
    (`#000000`) with a constant visible outline (`#303030`, brightening to
    `#4b4b4b` on hover) keeps it recognizable in every theme, dark or light.
  - Themed borders made the chrome brightness depend on the host skin
    (measured `#343434`); a constant `#0e0e0e` returns to the designed,
    theme-standard dark separators.
- **Consequences:**
  - (+) Seamless toolbar/page surfaces in every host theme, live re-theming
    preserved; the input and separators keep their designed dark look
    everywhere.
  - (−) On a light Premiere theme the dark separators and input contrast
    sharply against the light chrome (accepted — deliberate values, matches
    the panel's original identity).
  - (−) `--border` no longer adapts: elements that want a *lighter* separator
    (the start-page pin divider uses `--fg-dim` at reduced opacity) are
    styled independently.
