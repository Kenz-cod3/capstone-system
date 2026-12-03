/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./resources/**/*.blade.php",
    "./resources/**/*.js",
    "./resources/**/*.jsx",
    "./resources/**/*.ts",
    "./resources/**/*.tsx",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",

        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },

        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",

        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },

        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },

        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },

        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },

        chart: {
          1: "var(--chart-1)",
          2: "var(--chart-2)",
          3: "var(--chart-3)",
          4: "var(--chart-4)",
          5: "var(--chart-5)",
        },

        sidebar: {
          DEFAULT: "var(--sidebar)",
          foreground: "var(--sidebar-foreground)",
          primary: "var(--sidebar-primary)",
          "primary-foreground": "var(--sidebar-primary-foreground)",
          accent: "var(--sidebar-accent)",
          "accent-foreground": "var(--sidebar-accent-foreground)",
          border: "var(--sidebar-border)",
          ring: "var(--sidebar-ring)",
        },
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        heading: ["var(--font-heading)"],
      },
    },
  },
  plugins: [
    function ({ addUtilities }) {
      addUtilities({
        ".animate-in": {
          "animation-name": "enter",
          "animation-duration": "150ms",
          "--tw-enter-opacity": "initial",
          "--tw-enter-scale": "initial",
          "--tw-enter-rotate": "initial",
          "--tw-enter-translate-x": "initial",
          "--tw-enter-translate-y": "initial",
        },
        ".animate-out": {
          "animation-name": "exit",
          "animation-duration": "150ms",
          "--tw-exit-opacity": "initial",
          "--tw-exit-scale": "initial",
          "--tw-exit-rotate": "initial",
          "--tw-exit-translate-x": "initial",
          "--tw-exit-translate-y": "initial",
        },
        ".fade-in-0": { "--tw-enter-opacity": "0" },
        ".fade-out-0": { "--tw-exit-opacity": "0" },
        ".zoom-in-95": { "--tw-enter-scale": "0.95" },
        ".zoom-out-95": { "--tw-exit-scale": "0.95" },
        ".slide-in-from-top": { "--tw-enter-translate-y": "-100%" },
        ".slide-in-from-bottom": { "--tw-enter-translate-y": "100%" },
        ".slide-in-from-left": { "--tw-enter-translate-x": "-100%" },
        ".slide-in-from-right": { "--tw-enter-translate-x": "100%" },
        ".slide-in-from-top-2": { "--tw-enter-translate-y": "-0.5rem" },
        ".slide-in-from-bottom-2": { "--tw-enter-translate-y": "0.5rem" },
        ".slide-in-from-left-2": { "--tw-enter-translate-x": "-0.5rem" },
        ".slide-in-from-right-2": { "--tw-enter-translate-x": "0.5rem" },
        ".slide-out-to-top": { "--tw-exit-translate-y": "-100%" },
        ".slide-out-to-bottom": { "--tw-exit-translate-y": "100%" },
        ".slide-out-to-left": { "--tw-exit-translate-x": "-100%" },
        ".slide-out-to-right": { "--tw-exit-translate-x": "100%" },
        ".slide-out-to-top-2": { "--tw-exit-translate-y": "-0.5rem" },
        ".slide-out-to-bottom-2": { "--tw-exit-translate-y": "0.5rem" },
        ".slide-out-to-left-2": { "--tw-exit-translate-x": "-0.5rem" },
        ".slide-out-to-right-2": { "--tw-exit-translate-x": "0.5rem" },
        ".spin-in-1": { "--tw-enter-rotate": "1deg" },
        ".spin-in-2": { "--tw-enter-rotate": "2deg" },
        ".spin-in-3": { "--tw-enter-rotate": "3deg" },
        ".spin-in-6": { "--tw-enter-rotate": "6deg" },
        ".spin-in-12": { "--tw-enter-rotate": "12deg" },
        ".spin-in-45": { "--tw-enter-rotate": "45deg" },
        ".spin-in-90": { "--tw-enter-rotate": "90deg" },
        ".spin-in-180": { "--tw-enter-rotate": "180deg" },
        ".spin-out-1": { "--tw-exit-rotate": "1deg" },
        ".spin-out-2": { "--tw-exit-rotate": "2deg" },
        ".spin-out-3": { "--tw-exit-rotate": "3deg" },
        ".spin-out-6": { "--tw-exit-rotate": "6deg" },
        ".spin-out-12": { "--tw-exit-rotate": "12deg" },
        ".spin-out-45": { "--tw-exit-rotate": "45deg" },
        ".spin-out-90": { "--tw-exit-rotate": "90deg" },
        ".spin-out-180": { "--tw-exit-rotate": "180deg" },
      });
    },
  ],
};
