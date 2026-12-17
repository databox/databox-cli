import {expect} from 'chai'

import {
  BannerStream, LOGO, LOGO_WIDTH, isBareInvocation, logoLines, planBanner, showBanner, welcomeLines,
} from '../../src/lib/banner.js'

const ESC = '\u001B'

/** A terminal that records what is written to it. */
function terminal(overrides: Partial<BannerStream> = {}): {output: () => string} & BannerStream {
  const chunks: string[] = []
  return {
    columns: 120,
    getColorDepth: () => 24,
    isTTY: true,
    output: () => chunks.join(''),
    write(chunk: string) {
      chunks.push(chunk)
      return true
    },
    ...overrides,
  }
}

const OPTIONS = {
  bin: 'databox', env: {}, async sleep() {}, version: '9.9.9',
}

describe('banner: when it shows', () => {
  it('shows nothing off a terminal', () => {
    expect(planBanner(terminal({isTTY: false}), {})).to.equal(undefined)
  })

  it('shows nothing when DATABOX_NO_BANNER is set, or on a dumb terminal', () => {
    expect(planBanner(terminal(), {DATABOX_NO_BANNER: '1'})).to.equal(undefined)
    expect(planBanner(terminal(), {TERM: 'dumb'})).to.equal(undefined)
  })

  it('animates the logo in a colour terminal', () => {
    expect(planBanner(terminal(), {})).to.deep.equal({animate: true, depth: 24, logo: true})
  })

  it('keeps the logo but drops colour and animation under NO_COLOR', () => {
    expect(planBanner(terminal(), {NO_COLOR: '1'})).to.deep.equal({animate: false, depth: 1, logo: true})
  })

  it('does not animate in CI', () => {
    expect(planBanner(terminal(), {CI: 'true'})).to.include({animate: false, logo: true})
  })

  it('drops the logo, not the welcome, when the terminal is too narrow', () => {
    expect(planBanner(terminal({columns: LOGO_WIDTH}), {})).to.include({animate: false, logo: false})
    expect(planBanner(terminal({columns: LOGO_WIDTH + 2}), {})).to.include({logo: true})
  })

  it('is for `databox` alone, not for a command or a flag', () => {
    expect(isBareInvocation([])).to.equal(true)
    expect(isBareInvocation(['help'])).to.equal(false)
    expect(isBareInvocation(['--help'])).to.equal(false)
  })
})

describe('banner: what it draws', () => {
  it('fits the logo in an 80-column terminal', () => {
    expect(LOGO).to.have.length(10)
    expect(LOGO_WIDTH + 2).to.be.at.most(80)
    for (const line of logoLines(1)) expect(line.length).to.be.at.most(80)
  })

  it('draws the logo without escape codes when there is no colour', () => {
    const lines = logoLines(1)

    expect(lines.join('\n')).to.not.contain(ESC)
    expect(lines.map(line => line.slice(2))).to.deep.equal([...LOGO])
  })

  it('colours the logo by what the terminal supports', () => {
    expect(logoLines(24).join('')).to.contain(`${ESC}[38;2;`)
    expect(logoLines(8).join('')).to.contain(`${ESC}[38;5;69m`)
    expect(logoLines(4).join('')).to.contain(`${ESC}[94m`)
  })

  it('reveals the logo left to right during the sweep', () => {
    expect(logoLines(1, 0).join('').trim()).to.equal('')
    for (const line of logoLines(1, 20)) expect(line.length).to.be.at.most(22)
  })

  it('welcomes with the version and the first command to run', () => {
    const text = welcomeLines({bin: 'dbx', version: '9.9.9'}, 1).join('\n')

    expect(text).to.contain('Welcome to Databox CLI  v9.9.9')
    expect(text).to.contain('dbx auth login')
    expect(text).to.not.contain(ESC)
  })
})

describe('banner: showBanner', () => {
  it('writes nothing off a terminal', async () => {
    const stream = terminal({isTTY: false})

    await showBanner(stream, OPTIONS)

    expect(stream.output()).to.equal('')
  })

  it('sweeps the logo in, ends on the whole logo and shows the cursor again', async () => {
    const stream = terminal()

    await showBanner(stream, OPTIONS)

    const output = stream.output()
    expect(output).to.contain(`${ESC}[?25l`)
    expect(output.lastIndexOf(`${ESC}[?25h`)).to.be.greaterThan(output.lastIndexOf(`${ESC}[?25l`))
    // The last frame is the finished logo, so what stays on screen is what the static path draws.
    const lastFrame = output.slice(output.lastIndexOf(`${ESC}[${LOGO.length}A`))
    for (const line of logoLines(24)) expect(lastFrame).to.contain(line)
    expect(output).to.contain('Welcome to Databox CLI')
  })

  it('draws the logo once, with no cursor movement, when it cannot animate', async () => {
    const stream = terminal()

    await showBanner(stream, {...OPTIONS, env: {NO_COLOR: '1'}})

    expect(stream.output()).to.not.contain(ESC)
    expect(stream.output()).to.contain(LOGO[4])
    expect(stream.output()).to.contain('Welcome to Databox CLI  v9.9.9')
  })

  it('prints the welcome alone in a narrow terminal', async () => {
    const stream = terminal({columns: 60})

    await showBanner(stream, OPTIONS)

    expect(stream.output()).to.not.contain('█')
    expect(stream.output()).to.contain('Welcome to Databox CLI')
  })
})
