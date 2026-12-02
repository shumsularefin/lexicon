/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/index.html', './public/js/**/*.js', '!./public/js/icons.js'],
  theme: {
    extend: {
      // Theme-aware default for `border`, `border-t`, `divide-y`, etc.
      borderColor: { DEFAULT: 'var(--border)' }
    }
  },
  plugins: []
};
