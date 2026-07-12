const { hairlineWidth } = require('nativewind/theme');
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { primary: '#0EA5E9', secondary: '#10B981', danger: '#EF4444', accent: '#F59E0B' },
      },
    },
  },
  plugins: [require('nativewind/nativewind')],
};
