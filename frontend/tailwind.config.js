/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        chassis: "var(--surface-chassis)",
        canvas: "var(--surface-canvas)",
        surface: "var(--surface-base)",
        elevated: "var(--surface-elevated)",
        hover: "var(--surface-hover)",
        line: {
          subtle: "var(--border-subtle)",
          strong: "var(--border-strong)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          hover: "var(--accent-hover)",
          soft: "var(--accent-soft)",
          fg: "var(--accent-fg)",
        },
        ink: {
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
        },
      },
      fontFamily: {
        sans: [
          "'Bricolage Grotesque Variable'",
          "'PingFang SC'",
          "'HarmonyOS Sans SC'",
          "'Microsoft YaHei UI'",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "'Bricolage Grotesque Variable'",
          "'PingFang SC'",
          "'HarmonyOS Sans SC'",
          "'Microsoft YaHei UI'",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "'JetBrains Mono Variable'",
          "'Cascadia Code'",
          "Consolas",
          "ui-monospace",
          "SFMono-Regular",
          "monospace",
        ],
      },
      boxShadow: {
        sheet: "0 2px 6px rgba(0, 0, 0, 0.04), 0 18px 44px -16px rgba(0, 0, 0, 0.16)",
        card: "0 1px 2px rgba(0, 0, 0, 0.05), 0 8px 20px -8px rgba(0, 0, 0, 0.12)",
        modal: "0 24px 64px -14px rgba(0, 0, 0, 0.42)",
        "glow-accent": "0 0 28px -6px var(--accent-soft)",
      },
    },
  },
  plugins: [],
};
