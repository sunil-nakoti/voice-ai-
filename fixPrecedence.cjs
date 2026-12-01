const fs = require('fs');
const files = ['./backend/services/playbookExecutor.js', './backend/controllers/twilioController.js'];

files.forEach(file => {
  let content = fs.readFileSync(file, 'utf8');
  content = content.replace(/process\.env\.API_URL \|\| process\.env\.PUBLIC_APP_URL \? \`\$\{process\.env\.PUBLIC_APP_URL\}\/api\` : "https:\/\/api\.debtcatalyst\.io\/api"/g, 'process.env.API_URL || (process.env.PUBLIC_APP_URL ? `${process.env.PUBLIC_APP_URL}/api` : "https://api.debtcatalyst.io/api")');
  fs.writeFileSync(file, content);
});
console.log('Fixed operator precedence');
