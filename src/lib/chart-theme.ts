// Not in charts.tsx: that is a client module, and a server component importing a constant from it gets a
// client reference instead of the string.

/**
 * Chart colors, set on the dashboard's root element. Validated with the dataviz palette check against each
 * theme's surface: single series = brand green; two-way splits = blue + orange (orange is under 3:1 on white,
 * so those charts always carry visible text labels). Tailwind classes rather than globals.css: Tailwind
 * drops custom properties it never sees used in a stylesheet.
 */
export const CHART_THEME =
  '[--chart-primary:#15803d] [--chart-cat-1:#257de0] [--chart-cat-2:#f47230] [--chart-grid:#e5e7eb] [--chart-surface:#ffffff] ' +
  'dark:[--chart-primary:#22a352] dark:[--chart-cat-1:#338ced] dark:[--chart-cat-2:#e76624] dark:[--chart-grid:#263043] dark:[--chart-surface:#111a2b]';
