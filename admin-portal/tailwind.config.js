/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        bg:      '#04080F',
        surface: '#080F1C',
        panel:   '#0C1525',
        border:  'rgba(0,200,255,0.08)',
        cyan:    '#00C8FF',
        green:   '#00FF88',
        amber:   '#FFB800',
        red:     '#FF3A3A',
        purple:  '#A855F7',
      },
      fontFamily: {
        mono: ['"Share Tech Mono"', 'monospace'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        display: ['"Rajdhani"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
