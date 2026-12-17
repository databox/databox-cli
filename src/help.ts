import {Help} from '@oclif/core'

import {isBareInvocation, showBanner} from './lib/banner.js'

export default class DataboxHelp extends Help {
  async showHelp(argv: string[]): Promise<void> {
    // `databox help` reaches here with an empty argv too, so the process's own arguments decide.
    if (isBareInvocation()) {
      await showBanner(process.stdout, {bin: this.config.bin, version: this.config.version})
    }

    return super.showHelp(argv)
  }
}
