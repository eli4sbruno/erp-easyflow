/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#0F4C81',
          primaryHover: '#0a3863',
          accent: '#1B9C85',
          accentHover: '#15806c',
          dark: '#1B263B',
          danger: '#E74C3C',
          bg: '#F5F7FA',
        },
      },
    },
  },
  plugins: [],
}
