/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        chrome: "var(--surface-chrome)",
        base: "var(--surface-base)",
        subtle: "var(--surface-subtle)",
        surface: "var(--surface-base)",
        canvas: "var(--surface-subtle)",
        elevated: "var(--surface-chrome)",
        hover: "var(--surface-hover)",
        active: "var(--surface-active)",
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
          "'Segoe UI Variable'",
          "'Segoe UI'",
          "-apple-system",
          "BlinkMacSystemFont",
          "'PingFang SC'",
          "'HarmonyOS Sans SC'",
          "'Microsoft YaHei UI'",
          "system-ui",
          "sans-serif",
        ],
        display: [
          "'Segoe UI Variable'",
          "'Segoe UI'",
          "-apple-system",
          "BlinkMacSystemFont",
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
        xs: "0 1px 2px rgba(0, 0, 0, 0.05)",
        sm: "0 2px 6px rgba(0, 0, 0, 0.06)",
        popover: "0 10px 28px -6px rgba(0, 0, 0, 0.16), 0 0 0 1px var(--border-subtle)",
        modal: "0 20px 50px -12px rgba(0, 0, 0, 0.28)",
      },
    },
  },
  plugins: [],
};
