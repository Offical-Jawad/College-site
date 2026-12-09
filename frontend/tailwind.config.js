/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff', 100: '#dbe7ff', 200: '#bccff8', 300: '#8caef0',
          400: '#5685e3', 500: '#2f63d4', 600: '#1f4cb4', 700: '#1a3e93',
          800: '#173675', 900: '#142d5e',
        },
        primary: '#061B35',
        'on-primary': '#FFFFFF',
        'primary-container': '#1E314C',
        'on-primary-container': '#FFFFFF',
        secondary: '#E8B52D',
        'on-secondary': '#061B35',
        'secondary-container': '#FFDF9A',
        'on-secondary-container': '#251A00',
        surface: '#FFFFFF',
        'on-surface': '#1B1B1E',
        'surface-container-low': '#F5F5F5',
        'surface-container': '#EFEDF0',
        'surface-container-high': '#E4E2E4',
        'on-surface-variant': '#44474D',
        outline: '#74777E',
        'outline-variant': '#C4C6CE',
      },
      fontFamily: {
        sans: ['Outfit', 'system-ui', 'sans-serif'],
        display: ['"Red Hat Text"', 'sans-serif'],
        headline: ['"Red Hat Text"', 'sans-serif'],
        title: ['"Red Hat Text"', 'sans-serif'],
        body: ['"Instrument Sans"', 'sans-serif'],
        label: ['"Instrument Sans"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
