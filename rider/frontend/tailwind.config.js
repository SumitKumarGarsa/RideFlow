/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ink: {
          DEFAULT: '#111111',
          soft: '#4A4A46',
          muted: '#76766F',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          stone: '#F6F6F4',
          hover: '#ECECE8',
          line: '#E6E6E2',
        },
        transit: {
          DEFAULT: '#15803D',
          light: '#ECFDF3',
          border: '#BBF7D0',
        },
        signal: {
          DEFAULT: '#B45309',
          dot: '#D97706',
          light: '#FFFBEB',
          border: '#FDE68A',
        },
        danger: {
          DEFAULT: '#B91C1C',
          light: '#FEF2F2',
          border: '#FECACA',
        },
      },
      boxShadow: {
        sheet: '0 24px 60px -16px rgba(17, 17, 17, 0.16), 0 4px 16px -4px rgba(17, 17, 17, 0.08)',
        card: '0 8px 24px -8px rgba(17, 17, 17, 0.08), 0 1px 2px rgba(17, 17, 17, 0.04)',
        pill: '0 6px 20px -6px rgba(17, 17, 17, 0.14), 0 1px 2px rgba(17, 17, 17, 0.06)',
      },
    },
  },
  plugins: [],
}
