import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          black: "#0b0b0c",
          ink: "#141416",
          coal: "#1d1d21",
          red: "#e3121b",
          redDark: "#a80d14",
          yellow: "#ffc72c",
          white: "#ffffff",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Impact", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        kenburns: {
          "0%": { transform: "scale(1) translate(0,0)" },
          "100%": { transform: "scale(1.08) translate(-1%, -1%)" },
        },
        fadein: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
      },
      animation: {
        kenburns: "kenburns 14s ease-in-out infinite alternate",
        fadein: "fadein .6s ease-out both",
      },
    },
  },
  plugins: [],
} satisfies Config;
