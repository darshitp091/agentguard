import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: {
          primary: "rgb(var(--bg-primary) / <alpha-value>)",
          secondary: "rgb(var(--bg-secondary) / <alpha-value>)",
        },
        foreground: {
          primary: "rgb(var(--text-primary) / <alpha-value>)",
          secondary: "rgb(var(--text-secondary) / <alpha-value>)",
        },
        accent: "rgb(var(--accent) / <alpha-value>)",
        status: {
          good: "rgb(var(--status-good) / <alpha-value>)",
          warning: "rgb(var(--status-warning) / <alpha-value>)",
          critical: "rgb(var(--status-critical) / <alpha-value>)",
        },
        chart: {
          grid: "rgb(var(--chart-grid) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "ui-sans-serif", "system-ui"],
        mono: [
          "var(--font-jetbrains-mono)",
          "JetBrains Mono",
          "ui-monospace",
          "monospace",
        ],
      },
      fontSize: {
        page: ["24px", { lineHeight: "1.25", fontWeight: "600" }],
        section: ["16px", { lineHeight: "1.5", fontWeight: "600" }],
        body: ["14px", { lineHeight: "1.5", fontWeight: "400" }],
        caption: ["12px", { lineHeight: "1.4", fontWeight: "400" }],
        metric: [
          "clamp(2rem, 3vw, 2.5rem)",
          { lineHeight: "1.1", fontWeight: "600" },
        ],
      },
      borderRadius: {
        card: "8px",
        field: "8px",
        action: "6px",
        status: "999px",
      },
    },
  },
  plugins: [],
};

export default config;
