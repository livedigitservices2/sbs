import toast from 'react-hot-toast'

async function fetchFile(resource) {
  const response = await fetch(resource.url)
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
    window.open(resource.url, '_blank', 'noopener,noreferrer')
  }
}

export async function shareResource(resource) {
  // Public API entries have no moderation status. Never copy an unpublished URL.
  const unpublished = resource.status && resource.status !== 'approved'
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
      await navigator.share({ url: resource.url })
      return
    }
    await navigator.clipboard.writeText(resource.url)
    toast.success('Link copied to clipboard')
  } catch (error) {
    if (error.name !== 'AbortError') toast.error('Sharing unavailable. Download the file to share it.')
  }
}
