/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        cx: { bg: '#05070F', panel: '#0B1020', raised: '#111830', lime: '#C6F432', cyan: '#38D5F5', coral: '#FF6B81', amber: '#FFB547', text: '#E6EAF5', dim: '#8A94B2' },
        ink: { DEFAULT: '#1B1F1D', dim: '#77766C', rule: '#D9D4C7' },
        paper: '#FBFAF6',
        desk: '#ECE8DF',
        blueink: '#2347C5',
        vermil: '#D9411E',
        moss: '#2F6B4F',
        ochre: '#B7791F',
        canvas: '#F8FAFC',
        line: '#E2E8F0',
        muted: '#64748B',
        teal: { DEFAULT: '#0D9488', hover: '#0F766E', soft: '#F0FDFA' },
        amber: { ai: '#EA580C', soft: '#FFF7ED', line: '#FED7AA' },
        emerald: { qa: '#059669', soft: '#ECFDF5', line: '#A7F3D0' },
        crimson: { DEFAULT: '#DC2626', soft: '#FEF2F2' },
      },
    },
  },
  plugins: [],
}
