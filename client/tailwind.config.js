/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      colors: {
        stadium: {
          950: '#050b0e',
          900: '#091318',
          850: '#0d1a21',
          800: '#12222b',
          700: '#1b313d',
          600: '#274454',
        },
        turf: {
          400: '#34d399',
          500: '#10b981',
          600: '#059669',
        },
      },
      keyframes: {
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translate3d(0, 100%, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        'pop-badge': {
          '0%': { transform: 'scale(0.82)', opacity: '0.5' },
          '60%': { transform: 'scale(1.08)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        'slide-in': 'slide-in 0.25s ease-out',
        'slide-up': 'slide-up 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
        'pop-badge': 'pop-badge 0.28s ease-out',
      },
    },
  },
  plugins: [],
};
