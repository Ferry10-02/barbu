/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#142D4E',
          dark: '#0C1C32',
          light: '#1D3E69',
          muted: '#254A7A',
        },
        brand: {
          blue: '#245FC7',
          accent: '#4F8DF7',
        },
        surface: {
          bg: '#F6F8FB',
          card: '#FFFFFF',
          subtle: '#F1F5F9',
        },
        ink: {
          primary: '#0F1E36',
          secondary: '#52637A',
          muted: '#7B8CA3',
        },
        status: {
          success: '#15803D',
          warning: '#B45309',
          danger: '#B91C1C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 2px rgba(15, 30, 54, 0.04), 0 4px 16px rgba(15, 30, 54, 0.03)',
        drawer: '-12px 0 36px rgba(12, 28, 50, 0.12)',
      },
    },
  },
  plugins: [],
};
