import toast from 'react-hot-toast'

export function safeResourceUrl(value) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch { return '' }
}

async function fetchFile(resource) {
  const url = safeResourceUrl(resource.url)
  if (!url) throw new Error('Invalid URL')
  const response = await fetch(url)
  if (!response.ok) throw new Error('Media unavailable')
  const blob = await response.blob()
  const name = new URL(resource.url, window.location.href).pathname.split('/').pop()
  return new File([blob], decodeURIComponent(name || 'media'), { type: blob.type })
}

export async function downloadResource(resource) {
  try {
    const file = await fetchFile(resource)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    toast.error('Download unavailable. Open the original to save it.')
    const url = safeResourceUrl(resource.url)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export async function shareResource(resource) {
  // Public API entries have no moderation status. Never copy an unpublished URL.
  const url = safeResourceUrl(resource.url)
  if (!url) return toast.error('Invalid resource URL.')
  const unpublished = resource.status && !['approved', 'published'].includes(resource.status)
  try {
    if (unpublished) {
      if (navigator.share && navigator.canShare) {
        const files = [await fetchFile(resource)]
        if (navigator.canShare({ files })) {
          await navigator.share({ files })
          return
        }
      }
      toast('Download the poster to share the file. Links are available after approval.')
      return
    }
    if (navigator.share) {
      await navigator.share({ url })
      return
    }
    await navigator.clipboard.writeText(url)
    toast.success('Link copied to clipboard')
  } catch (error) {
    if (error.name !== 'AbortError') toast.error('Sharing unavailable. Download the file to share it.')
  }
}
