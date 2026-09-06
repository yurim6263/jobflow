export async function downloadStorageFile(supabase, bucket, storagePath, fileName) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(storagePath, 60)
  if (error) throw error
  const response = await fetch(data.signedUrl)
  if (!response.ok) throw new Error('파일을 내려받지 못했습니다.')
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = window.document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  window.document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(objectUrl)
}
