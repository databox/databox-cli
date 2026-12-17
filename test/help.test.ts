import {runCommand} from '@oclif/test'
import {expect} from 'chai'

const WELCOME = 'Welcome to Databox CLI'

describe('root help', () => {
  const originalArgv = process.argv
  const originalIsTTY = process.stdout.isTTY

  afterEach(() => {
    process.argv = originalArgv
    process.stdout.isTTY = originalIsTTY
  })

  // What a user's shell passes: the bin, then their arguments. Under mocha argv holds the spec glob.
  async function inTerminal(args: string[]): Promise<string> {
    process.argv = [originalArgv[0], 'databox', ...args]
    process.stdout.isTTY = true
    const {stdout} = await runCommand(args, {root: process.cwd()})
    return stdout
  }

  it('shows the welcome above the help for `databox` alone in a terminal', async () => {
    const stdout = await inTerminal([])

    expect(stdout).to.contain(WELCOME)
    expect(stdout.indexOf(WELCOME)).to.be.lessThan(stdout.indexOf('USAGE'))
  })

  it('shows the help alone for `databox help` and `databox --help`', async () => {
    for (const args of [['help'], ['--help']]) {
      // eslint-disable-next-line no-await-in-loop -- each run swaps process.argv
      const stdout = await inTerminal(args)

      expect(stdout).to.contain('USAGE')
      expect(stdout).to.not.contain(WELCOME)
    }
  })

  it('shows the help alone off a terminal', async () => {
    process.argv = [originalArgv[0], 'databox']
    process.stdout.isTTY = false
    const {stdout} = await runCommand([], {root: process.cwd()})

    expect(stdout).to.contain('USAGE')
    expect(stdout).to.not.contain(WELCOME)
  })
})
