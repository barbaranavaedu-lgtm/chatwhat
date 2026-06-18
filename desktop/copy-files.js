const fs = require('fs');
const path = require('path');

function copyFileSync(src, dest) {
  const dir = path.dirname(dest);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.copyFileSync(src, dest);
  console.log(`Copied ${src} -> ${dest}`);
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const files = fs.readdirSync(src);
  for (const file of files) {
    const srcPath = path.join(src, file);
    const destPath = path.join(dest, file);
    const stat = fs.statSync(srcPath);
    if (stat.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('Copying backend files...');
copyFileSync(path.join(__dirname, '../backend/server.js'), path.join(__dirname, 'backend/server.js'));
copyFileSync(path.join(__dirname, '../backend/database.js'), path.join(__dirname, 'backend/database.js'));
copyFileSync(path.join(__dirname, '../backend/package.json'), path.join(__dirname, 'backend/package.json'));

console.log('Copying frontend/dist...');
copyDirSync(path.join(__dirname, '../frontend/dist'), path.join(__dirname, 'frontend/dist'));

console.log('Files copied successfully!');
