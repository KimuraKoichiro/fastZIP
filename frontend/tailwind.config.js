/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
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
          "'Segoe UI Variable'",
          "'Microsoft YaHei UI'",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "'Bricolage Grotesque Variable'",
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
        sheet: "0 1px 2px rgba(18, 26, 22, 0.04), 0 8px 24px -6px rgba(18, 26, 22, 0.06)",
        modal: "0 16px 48px -10px rgba(12, 20, 17, 0.24)",
      },
    },
  },
  plugins: [],
};
