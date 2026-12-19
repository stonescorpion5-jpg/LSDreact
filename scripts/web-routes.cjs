const { copyFileSync, mkdirSync } = require('node:fs');

// The FTP host serves directory indexes without an SPA rewrite rule.
for (const route of ['design', 'settings', 'simulate']) {
  mkdirSync('dist/' + route, { recursive: true });
  copyFileSync('dist/index.html', 'dist/' + route + '/index.html');
}
