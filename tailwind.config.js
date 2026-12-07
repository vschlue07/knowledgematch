/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
      },
      colors: {
        background: "#F8FAFC",
        navy: {
          DEFAULT: "#172554",
          50: "#EEF2FF",
          100: "#E0E7FF",
          600: "#1E3A8A",
          700: "#1E2F6E",
          900: "#172554",
        },
        accent: {
          DEFAULT: "#7C3AED",
          50: "#F5F3FF",
          100: "#EDE9FE",
          200: "#DDD6FE",
          600: "#7C3AED",
          700: "#6D28D9",
        },
        good: "#16A34A",
        warn: "#F59E0B",
        bad: "#EF4444",
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06)",
        lift: "0 4px 16px -4px rgba(15,23,42,0.10), 0 2px 4px rgba(15,23,42,0.04)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out",
      },
    },
  },
  plugins: [],
};
