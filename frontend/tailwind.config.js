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
          "'Geist Variable'",
          "'Segoe UI Variable'",
          "'Microsoft YaHei UI'",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "'Space Grotesk Variable'",
          "'Geist Variable'",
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
        panel: "0 1px 2px rgba(0, 0, 0, 0.14), 0 4px 16px rgba(0, 0, 0, 0.08)",
        modal: "0 24px 60px -12px rgba(0, 0, 0, 0.55)",
      },
    },
  },
  plugins: [],
};
