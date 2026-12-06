/**
 * Endpoints that can be opened to public API keys.
 * The key is the scope name used in `middleware.apiKey({ scope })`.
 */
const apiKeyScopes = {
  'players.show': {
    method: 'GET',
    path: '/players/{username}',
    description: "Informations d'un joueur",
  },
} as const

type ApiKeyScope = keyof typeof apiKeyScopes

const apiKeyScopeNames = Object.keys(apiKeyScopes) as ApiKeyScope[]

const API_KEY_PREFIX = 'pgb_'

const defaultRateLimit = {
  max: 60,
  window: 60,
}

export { apiKeyScopes, apiKeyScopeNames, API_KEY_PREFIX, defaultRateLimit, type ApiKeyScope }
