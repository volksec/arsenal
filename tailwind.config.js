/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cyber: {
          bg: '#0a0e14',
          panel: '#0f141b',
          card: '#141a23',
          border: '#1f2937',
          accent: '#22d3ee',
          accent2: '#a855f7',
          success: '#22c55e',
          warning: '#eab308',
          danger: '#ef4444',
          critical: '#dc2626',
          info: '#3b82f6',
          muted: '#64748b'
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      },
      animation: {
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'fade-in': 'fade-in 0.2s ease-out'
      },
      keyframes: {
        'pulse-glow': {
          '0%, 100%': { opacity: 1, boxShadow: '0 0 8px rgba(34, 211, 238, 0.5)' },
          '50%': { opacity: 0.85, boxShadow: '0 0 16px rgba(34, 211, 238, 0.8)' }
        },
        'fade-in': {
          '0%': { opacity: 0, transform: 'translateY(4px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' }
        }
      }
    }
  },
  plugins: []
}
