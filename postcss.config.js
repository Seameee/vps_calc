// Tailwind v4 ships its own PostCSS plugin (Lightning CSS inside); autoprefixer
// is no longer needed because Lightning CSS adds prefixes from the build targets.
export default {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};
