const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '..')
const sourceDir = path.join(root, 'cloudfunctions', '_shared')
const targetDir = path.join(root, 'cloudfunctions', 'aiGateway', '_shared')

fs.mkdirSync(targetDir, { recursive: true })

for (const entry of fs.readdirSync(targetDir)) {
  fs.rmSync(path.join(targetDir, entry), { recursive: true, force: true })
}

for (const entry of fs.readdirSync(sourceDir)) {
  if (entry.endsWith('.js')) {
    fs.copyFileSync(path.join(sourceDir, entry), path.join(targetDir, entry))
  }
}

console.log('Synced cloudfunctions/_shared to cloudfunctions/aiGateway/_shared')
