/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['"Inter Variable"', 'system-ui', 'sans-serif'] },
      colors: {
        navy: { 50: '#EEF3FF', 100: '#DCE6FF', 200: '#B9CCFE', 300: '#8EAAF8', 400: '#5F80EC', 500: '#3B5BDB', 600: '#2A47C2', 700: '#1E3A8A', 800: '#182F6E', 900: '#0F1F4A', 950: '#0A1432' },
        cream: { 50: '#FFFBF5', 100: '#FDF3E4', 200: '#F8E3C4' },
        coffee: { 500: '#9A6A44', 600: '#7C5233', 700: '#5E3D25' },
      },
      boxShadow: { soft: '0 1px 2px rgba(15,31,74,.06), 0 8px 24px -12px rgba(15,31,74,.18)' },
      keyframes: {
        'pop-in': { '0%': { opacity: 0, transform: 'scale(.96) translateY(6px)' }, '100%': { opacity: 1, transform: 'none' } },
        'slide-up': { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'none' } },
        pulse2: { '0%,100%': { boxShadow: '0 0 0 0 rgba(59,91,219,.45)' }, '50%': { boxShadow: '0 0 0 8px rgba(59,91,219,0)' } },
      },
      animation: { 'pop-in': 'pop-in .18s ease-out', 'slide-up': 'slide-up .22s ease-out', pulse2: 'pulse2 1.6s infinite' },
    },
  },
  plugins: [],
}
