import router from '@adonisjs/core/services/router'

import { controllers } from '#generated/controllers'
import { middleware } from '#start/kernel'

/**
 * Internal management of public API keys (website + staff dashboard)
 */
router
  .group(() => {
    router.get('/', [controllers.apikey.ApiKey, 'index']).as('index')
    router.get('/scopes', [controllers.apikey.ApiKey, 'scopes']).as('scopes')
    router.post('/', [controllers.apikey.ApiKey, 'create']).as('create')
    router.get('/:id', [controllers.apikey.ApiKey, 'show']).as('show')
    router.put('/:id', [controllers.apikey.ApiKey, 'update']).as('update')
    router.delete('/:id', [controllers.apikey.ApiKey, 'delete']).as('delete')
    router.post('/:id/approve', [controllers.apikey.ApiKey, 'approve']).as('approve')
    router.post('/:id/reject', [controllers.apikey.ApiKey, 'reject']).as('reject')
    router.post('/:id/revoke', [controllers.apikey.ApiKey, 'revoke']).as('revoke')
    router.post('/:id/regenerate', [controllers.apikey.ApiKey, 'regenerate']).as('regenerate')
  })
  .prefix('api-keys')
  .as('api_keys')
  .middleware(middleware.auth())
