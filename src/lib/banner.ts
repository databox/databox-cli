import {colorEnabled} from './output.js'

export const LOGO: readonly string[] = [
  '      ▄▄██▄▄',
  '  ▄▄██████████▄▄          ▄▄                         ▄▄',
  '▄███████▀▀███████▄        ██           ██            ██',
  '████████  ████████     ▄▄▄██   ▄▄▄▄   ▄██▄▄   ▄▄▄▄   ██▄▄▄    ▄▄▄▄   ▄▄  ▄▄',
  '████████  █  █████    ██▀▀██   ▀▀▀██  ▀██▀▀   ▀▀▀██  ██▀▀██  ██▀▀██  ▀█▄▄█▀',
  '█████▀▀█  █  █████    ██  ██  ▄█████   ██    ▄█████  ██  ██  ██  ██    ██',
  '█████  █  █  █████    ██▄▄██  ██▄▄██   ██▄▄  ██▄▄██  ██▄▄██  ██▄▄██  ▄█▀▀█▄',
  '▀████▄▄█▄▄█▄▄████▀     ▀▀▀▀▀   ▀▀▀▀▀    ▀▀▀   ▀▀▀▀▀  ▀▀▀▀▀    ▀▀▀▀   ▀▀  ▀▀',
  '  ▀▀██████████▀▀',
  '      ▀▀██▀▀',
]

export const LOGO_WIDTH = Math.max(...LOGO.map(row => row.length))

/** What a terminal can show: no colour, 16 colours, 256 colours, or 24-bit. */
export type ColorDepth = 1 | 4 | 8 | 24

export interface BannerStream {
  columns?: number
  getColorDepth?: (env?: NodeJS.ProcessEnv) => number
  isTTY?: boolean
  write: (chunk: string) => unknown
}

export interface BannerPlan {
  animate: boolean
  depth: ColorDepth
  /** False when the terminal is too narrow for the logo; the welcome text still prints. */
  logo: boolean
}

export interface BannerOptions {
  bin: string
  env?: NodeJS.ProcessEnv
  sleep?: (ms: number) => Promise<void>
  version: string
}

type Rgb = readonly [number, number, number]

/** Databox blue: brand-400 at the top of the logo, brand-600 at the bottom, brand-100 for the sweep's edge. */
const BLUE_TOP: Rgb = [104, 134, 242]
const BLUE_BOTTOM: Rgb = [64, 94, 209]
const BLUE: Rgb = [77, 113, 241]
const SHINE: Rgb = [195, 205, 239]

const MARGIN = '  '
const EDGE = 6
const STEP = 3
const FRAME_MS = 16

const HIDE_CURSOR = '\u001B[?25l'
const SHOW_CURSOR = '\u001B[?25h'

export function isBareInvocation(argv: readonly string[] = process.argv.slice(2)): boolean {
  return argv.length === 0
}

/**
 * Decides what to show, or `undefined` for nothing: off a terminal, on a dumb terminal, or when
 * DATABOX_NO_BANNER is set. NO_COLOR keeps the logo and drops its colour and its animation.
 */
export function planBanner(stream: BannerStream, env: NodeJS.ProcessEnv = process.env): BannerPlan | undefined {
  if (!stream.isTTY || env.DATABOX_NO_BANNER || env.TERM === 'dumb') return undefined

  const reported = colorEnabled(false, env) ? stream.getColorDepth?.(env) ?? 4 : 1
  const depth = ([24, 8, 4] as const).find(level => reported >= level) ?? 1
  const logo = (stream.columns ?? 80) >= LOGO_WIDTH + MARGIN.length

  return {animate: logo && depth > 1 && !env.CI, depth, logo}
}

function paint(text: string, [red, green, blue]: Rgb, depth: ColorDepth, shine = false): string {
  if (depth === 1 || text === '') return text
  if (depth === 24) return `\u001B[38;2;${red};${green};${blue}m${text}\u001B[39m`
  // The nearest fixed colours: 69 and 153 in the 256 palette, bright blue and bright white in 16.
  if (depth === 8) return `\u001B[38;5;${shine ? 153 : 69}m${text}\u001B[39m`
  return `\u001B[${shine ? 97 : 94}m${text}\u001B[39m`
}

function style(text: string, code: number, depth: ColorDepth): string {
  return depth === 1 ? text : `\u001B[${code}m${text}\u001B[22m`
}

function rowColor(row: number): Rgb {
  const t = row / (LOGO.length - 1)
  const mix = (from: number, to: number) => Math.round(from + ((to - from) * t))
  return [mix(BLUE_TOP[0], BLUE_BOTTOM[0]), mix(BLUE_TOP[1], BLUE_BOTTOM[1]), mix(BLUE_TOP[2], BLUE_BOTTOM[2])]
}

/**
 * The logo's rows, indented. `reveal` is how many columns the sweep has reached; its leading
 * edge is lighter. Left out, the whole logo is drawn.
 */
export function logoLines(depth: ColorDepth, reveal: number = LOGO_WIDTH + EDGE): string[] {
  const edgeStart = Math.max(0, reveal - EDGE)

  return LOGO.map((row, index) => {
    const body = paint(row.slice(0, edgeStart), rowColor(index), depth)
    const edge = paint(row.slice(edgeStart, Math.max(0, reveal)), SHINE, depth, true)
    return `${MARGIN}${body}${edge}`.trimEnd()
  })
}

export function welcomeLines(options: Pick<BannerOptions, 'bin' | 'version'>, depth: ColorDepth): string[] {
  return [
    `${MARGIN}${style('Welcome to Databox CLI', 1, depth)}  ${style(`v${options.version}`, 2, depth)}`,
    `${MARGIN}Your data sources, datasets, metrics and dashboards, from the terminal.`,
    '',
    `${MARGIN}New here? Run ${paint(`${options.bin} auth login`, BLUE, depth)} to connect your account.`,
  ]
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms)
  })
}

async function sweep(stream: BannerStream, depth: ColorDepth, sleep: (ms: number) => Promise<void>): Promise<void> {
  // Ctrl+C mid-sweep would otherwise leave the cursor hidden in the user's shell.
  const onInterrupt = () => {
    stream.write(SHOW_CURSOR)
    // eslint-disable-next-line n/no-process-exit, unicorn/no-process-exit -- the default SIGINT exit, after restoring the cursor
    process.exit(130)
  }

  process.once('SIGINT', onInterrupt)
  stream.write(HIDE_CURSOR)
  try {
    const last = LOGO_WIDTH + EDGE
    for (let reveal = 0; reveal < last + STEP; reveal += STEP) {
      // Each frame redraws the same rows in place: back up over the last frame, clear, write.
      if (reveal > 0) stream.write(`\u001B[${LOGO.length}A`)
      stream.write(logoLines(depth, Math.min(reveal, last)).map(line => `\r\u001B[2K${line}\n`).join(''))
      // eslint-disable-next-line no-await-in-loop -- frames are sequential by nature
      await sleep(FRAME_MS)
    }
  } finally {
    stream.write(SHOW_CURSOR)
    process.removeListener('SIGINT', onInterrupt)
  }
}

export async function showBanner(stream: BannerStream, options: BannerOptions): Promise<void> {
  const plan = planBanner(stream, options.env)
  if (!plan) return

  if (plan.logo) {
    stream.write('\n')
    if (plan.animate) await sweep(stream, plan.depth, options.sleep ?? wait)
    else stream.write(`${logoLines(plan.depth).join('\n')}\n`)
  }

  stream.write(`\n${welcomeLines(options, plan.depth).join('\n')}\n\n`)
}
