// Static / GitHub Pages fallback: node scripts/export-static.js  -> public/data/portfolio.json
const fs = require('fs'), path = require('path');
const { buildPortfolio } = require('../lib/portfolio');
const out = path.join(__dirname, '..', 'public', 'data');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'portfolio.json'), JSON.stringify(buildPortfolio(), null, 2));
console.log('Wrote public/data/portfolio.json');
