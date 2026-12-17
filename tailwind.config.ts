import type { Config } from "tailwindcss";

// Todos los colores salen de tokens CSS (src/app/globals.css). Para cambiar la marca se edita ahi.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: token("bg"),
        surface: "var(--surface-c)",
        raised: token("raised"),
        line: "var(--line-c)",
        fg: token("fg"),
        muted: token("muted"),
        brand: token("brand"),
        "brand-fg": token("brand-fg"),
        "brand-soft": token("brand-soft"),
        sidebar: token("sidebar"),
        danger: token("danger"),
      },
      keyframes: { pop: { from: { opacity: "0", transform: "scale(.95)" } } },
      animation: { pop: "pop .35s both" },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
