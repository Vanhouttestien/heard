/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        calm: {
          50: '#f4f8fb',
          100: '#e8f1f7',
          700: '#1f4f6f',
          800: '#163b54',
          900: '#102b3d'
        }
      }
    },
  },
  plugins: [],
}
