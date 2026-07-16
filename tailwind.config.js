/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        gym: {
          bg: "#02060C",
          elevated: "#07101A",
          surface: "#09131F",
          surface2: "#0D1927",
          surface3: "#112033",
          border: "#1B2B3D",
          borderStrong: "#25415F",
          text: "#F7FAFF",
          muted: "#91A0B3",
          dim: "#637286",
          blue: "#1687FF",
          blueStrong: "#0875F5",
          blueSoft: "#43A4FF",
          cyan: "#24D0F3",
          green: "#35D07F",
          amber: "#FFB43A",
          red: "#FF5D5D",
        },
      },
      borderRadius: {
        card: "14px",
        control: "10px",
      },
      boxShadow: {
        card: "0 10px 30px rgba(0,0,0,.28)",
        blue: "0 0 28px rgba(22,135,255,.22)",
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      maxWidth: {
        desktop: "1440px",
      },
      spacing: {
        nav: "72px",
        tab: "68px",
      },
      transitionTimingFunction: {
        iron: "cubic-bezier(.2,.8,.2,1)",
      },
    },
  },
  plugins: [],
};
