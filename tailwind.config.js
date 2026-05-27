/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cyber: {
          bg:       '#0d0d0d',  // near-pure black
          panel:    '#111111',  // sidebar / panel surfaces
          card:     '#1a1a1a',  // card backgrounds
          border:   '#2a2a2a',  // dividers and borders
          accent:   '#ef4444',  // primary red — active nav, buttons, focus
          accent2:  '#f97316',  // orange-red — backend section, secondary accent
          success:  '#22c55e',
          warning:  '#eab308',
          danger:   '#ef4444',
          critical: '#dc2626',
          info:     '#3b82f6',
          muted:    '#52525b',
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
          '0%, 100%': { opacity: 1, boxShadow: '0 0 8px rgba(239, 68, 68, 0.5)' },
          '50%':       { opacity: 0.85, boxShadow: '0 0 20px rgba(239, 68, 68, 0.85)' }
        },
        'fade-in': {
          '0%':   { opacity: 0, transform: 'translateY(4px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' }
        }
      }
    }
  },
  plugins: []
}
