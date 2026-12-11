import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'hsl(var(--bg-canvas))',
        surface: 'hsl(var(--bg-surface))',
        subtle: 'hsl(var(--bg-subtle))',
        ink: 'hsl(var(--text-primary))',
        muted: 'hsl(var(--text-muted))',
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        border: 'hsl(var(--border-default))',
        danger: 'hsl(var(--danger))',
      },
    },
  },
  plugins: [],
};

export default config;
