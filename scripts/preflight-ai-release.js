const { spawnSync } = require('child_process')

const commands = [
  ['npm.cmd', ['run', 'typecheck']],
  ['npm.cmd', ['run', 'validate:data']],
  ['npm.cmd', ['run', 'test:recommend']],
  ['npm.cmd', ['run', 'test:ai-gateway']],
  ['npm.cmd', ['run', 'test:generated-recipe']],
  ['npm.cmd', ['run', 'validate:ai-acceptance']]
]

for (const [command, args] of commands) {
  const commandText = [command, ...args].join(' ')
  console.log(`\n> ${commandText}`)
  const result = process.platform === 'win32'
    ? spawnSync(commandText, {
      stdio: 'inherit',
      shell: true
    })
    : spawnSync(command, args, {
      stdio: 'inherit',
      shell: false
    })

  if (result.error) {
    console.error(result.error.message)
    process.exit(1)
  }

  if (result.status !== 0) {
    process.exit(result.status || 1)
  }
}

console.log('\nAI 加强版发布前检查通过。')
