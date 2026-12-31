// DZR-22: React can fail during cleanup when a managed head node was detached.
// A fresh document restores the head. Never reload a form route or loop on a persistent error.
export function recoverHome(event: ErrorEvent) {
  if (location.pathname !== '/' || !(event.error instanceof TypeError)) return
  const { message } = event.error
  const detachedNode = message.includes('.stateNode).parentNode.removeChild')
    || message === "Cannot read properties of null (reading 'removeChild')"
    || message.endsWith('.stateNode.parentNode is null')
    || /^can't access property "removeChild", .+ is null$/.test(message)
  if (!detachedNode) return
  if (!event.filename.startsWith(location.origin + '/_next/static/')) return

  const key = 'dzr:home-head-retry'
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch {
    return
  }
  location.reload()
}
