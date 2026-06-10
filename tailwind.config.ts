import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        base: '#f5f8ff',
        card: '#ffffff',
        surface: '#eef2fa',
        border: '#d0daf0',
        accent: {
          DEFAULT: '#2DBE7A',
          hover: '#25a86a',
          muted: '#2DBE7A20',
        },
        navy: {
          DEFAULT: '#1B3A6B',
          light: '#244d8f',
          muted: '#1B3A6B20',
        },
        purple: {
          DEFAULT: '#8b5cf6',
          muted: '#8b5cf620',
        },
        emerald: {
          DEFAULT: '#10b981',
          muted: '#10b98120',
        },
        amber: {
          DEFAULT: '#f59e0b',
          muted: '#f59e0b20',
        },
        pink: {
          DEFAULT: '#e8197e',
          muted: '#e8197e20',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 1.5s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
}

export default config
