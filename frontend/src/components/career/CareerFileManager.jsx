import { useState } from 'react'
import Button from '../ui/Button.jsx'
import FileDropZone from '../ui/FileDropZone.jsx'
import { addCareerAttachment, deleteCareerAttachment } from '../../services/api.js'
import { supabase } from '../../services/supabase.js'
import { downloadStorageFile } from '../../utils/downloadStorageFile.js'

const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

export default function CareerFileManager({ token, userId, section, item, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const files = item.attachments || []

  function fileSize(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`
  }

  async function upload(file) {
    if (!allowedTypes.includes(file.type)) return setError('PDF, JPG, PNG, WebP 파일만 첨부할 수 있습니다.')
    if (file.size > 10 * 1024 * 1024) return setError('파일 크기는 10MB 이하여야 합니다.')
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const path = `${userId}/${section}/${item.id}/${crypto.randomUUID()}-${safeName}`
    setBusy(true); setError('')
    try {
      const { error: uploadError } = await supabase.storage.from('career-files').upload(path, file)
      if (uploadError) throw uploadError
      try { await addCareerAttachment(token, section, item.id, { file_name: file.name, storage_path: path, mime_type: file.type, file_size: file.size }) }
      catch (apiError) { await supabase.storage.from('career-files').remove([path]); throw apiError }
      await onChanged()
    } catch (e) { setError(e.message || '파일 업로드에 실패했습니다.') } finally { setBusy(false) }
  }

  async function download(file) {
    setError('')
    try { await downloadStorageFile(supabase, 'career-files', file.storage_path, file.file_name) }
    catch (e) { setError(e.message || '파일 다운로드에 실패했습니다.') }
  }

  async function remove(file) {
    setBusy(true); setError('')
    try { await deleteCareerAttachment(token, section, item.id, file.id); await onChanged() }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  return <div className="career-files">
    <div className="career-files__header">
      <div><strong>증빙자료</strong><span>{files.length}개</span></div>
      <label className={`button button--secondary ${busy ? 'is-disabled' : ''}`}>{busy ? '처리 중...' : '파일 추가'}<input hidden type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) upload(file) }} /></label>
    </div>
    <FileDropZone className="file-drop-zone--evidence" accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={busy} onFile={upload} openOnClick={false}>
    {files.length ? <div className="career-file-list">{files.map((file) => <div className="career-file" key={file.id}>
      <div className="career-file__info"><span className="career-file__icon" aria-hidden="true">▤</span><div><strong title={file.file_name}>{file.file_name}</strong><span>{fileSize(file.file_size)}</span></div></div>
      <div className="career-file__actions"><Button variant="secondary" disabled={busy} onClick={() => download(file)}>다운로드</Button><Button variant="danger" disabled={busy} onClick={() => remove(file)}>삭제</Button></div>
    </div>)}</div> : <div className="career-files__empty"><span>첨부된 증빙자료가 없습니다.</span><small>PDF 또는 이미지 파일을 이곳에 끌어 놓으세요.</small></div>}
    </FileDropZone>
    {error && <p className="form-error">{error}</p>}
  </div>
}
