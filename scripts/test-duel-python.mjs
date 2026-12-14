import { spawnSync } from 'node:child_process'

const python = process.env.DUEL_CPSAT_PYTHON || 'python'
for (const directory of ['server', 'scripts/experiments/duel-cpsat']) {
  const result = spawnSync(python, ['-m', 'unittest', 'discover', '-s', directory], {
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.status !== 0) {
    if (result.error) {
      console.error(`Cannot start ${python}: ${result.error.message}\nSet DUEL_CPSAT_PYTHON to the Python 3.12 solver environment's executable.`)
    } else if (result.signal) {
      console.error(`Python tests in ${directory} stopped with ${result.signal}.`)
    }
    process.exitCode = result.status ?? 1
    break
  }
}
