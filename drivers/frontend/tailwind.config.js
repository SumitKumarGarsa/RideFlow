/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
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
      },
    },
  },
  plugins: [],
};
