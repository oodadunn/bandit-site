import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bandit: {
          black: "#0A0A0A",
          green: "#1f3b2e",
          "green-muted": "#2d5643",
          grey: "#6B7280",
          "grey-light": "#F3F4F6",
          "grey-mid": "#1A1A1A",
        },
        forest: "#1f3b2e",
        brass: "#ab9a6f",
        ink: "#262626",
        paper: "#fafafa",
      },
      fontFamily: {
        sans: ["var(--font-barlow)", "system-ui", "sans-serif"],
        display: ["var(--font-barlow-condensed)", "var(--font-barlow)", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "monospace"],
      },
      animation: {
        "pulse-green": "pulse-green 2s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
      keyframes: {
        "pulse-green": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(57,255,20,0.4)" },
          "50%": { boxShadow: "0 0 0 8px rgba(57,255,20,0)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
