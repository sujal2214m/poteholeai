/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Design system — dark slate palette
        surface: {
          900: "#0a0f1e",
          800: "#0f172a",
          700: "#1e293b",
          600: "#334155",
        },
        brand: {
          DEFAULT: "#6366f1",
          dark:    "#4f46e5",
          light:   "#818cf8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      animation: {
        "slide-in":  "slideIn 0.3s ease",
        "fade-in":   "fadeIn 0.4s ease",
        "pulse-dot": "pulseDot 2s infinite",
      },
      keyframes: {
        slideIn:  { from: { opacity: 0, transform: "translateY(-8px)" }, to: { opacity: 1, transform: "translateY(0)" } },
        fadeIn:   { from: { opacity: 0 }, to: { opacity: 1 } },
        pulseDot: { "0%,100%": { opacity: 1 }, "50%": { opacity: 0.4 } },
      },
    },
  },
  plugins: [],
};
