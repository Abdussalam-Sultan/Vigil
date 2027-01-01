import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8F7F2',
        surface: '#FFFFFF',
        'surface-muted': '#F2EFE8',
        ink: '#1A2420',
        'ink-muted': '#55635D',
        forest: {
          DEFAULT: '#1E4D3B',
          hover: '#163B2D',
          soft: '#EAF2ED',
        },
        sage: {
          DEFAULT: '#5F776B',
          light: '#DCE5DF',
          soft: '#F0F4F1',
        },
        butter: {
          DEFAULT: '#F5E5B0',
          border: '#E2C874',
          ink: '#6B4F0A',
        },
        line: '#E3E0D6',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Newsreader"', 'Georgia', 'serif'],
      },
      boxShadow: {
        subtle: '0 1px 2px rgba(26, 36, 32, 0.04), 0 4px 12px -4px rgba(26, 36, 32, 0.05)',
      },
    },
  },
  plugins: [],
};

export default config;
