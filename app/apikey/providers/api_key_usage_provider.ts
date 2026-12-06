import type { ApplicationService } from '@adonisjs/core/types'

import { ApiKeyUsageManager } from '#apikey/services/api_key_usage_manager'

const SYNC_INTERVAL = 30_000

export default class ApiKeyUsageProvider {
  constructor(protected app: ApplicationService) {}

  /**
   * Register bindings to the container
   */
  register() {
    this.app.container.singleton('apikey.usage', () => new ApiKeyUsageManager())
  }

  /**
   * The process has been started
   */
  async ready() {
    const manager = await this.app.container.make('apikey.usage')

    // Write the buffered usage every 30 seconds
    manager.schedule(SYNC_INTERVAL)
  }

  /**
   * Preparing to shutdown the app
   */
  async shutdown() {
    const manager = await this.app.container.make('apikey.usage')
    manager.stopSchedule()

    // Don't lose the usage collected since the last sync
    await manager.syncToDatabase()
  }
}

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'apikey.usage': ApiKeyUsageManager
  }
}
