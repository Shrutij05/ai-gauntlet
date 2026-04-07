import { useState, useRef } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'

const API = 'http://localhost:8000'

export default function UploadScreen() {
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [status, setStatus] = useState('idle') // idle | uploading | analysing | error
  const [errorMsg, setErrorMsg] = useState('')
  const inputRef = useRef()
  const navigate = useNavigate()

  function handleFile(f) {
    if (f && f.name.endsWith('.csv')) {
      setFile(f)
      setErrorMsg('')
    } else {
      setErrorMsg('Please select a CSV file.')
    }
  }

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    handleFile(f)
  }

  async function handleAnalyse() {
    if (!file) return
    setStatus('uploading')
    setErrorMsg('')
    try {
      const form = new FormData()
      form.append('file', file)
      const { data: upload } = await axios.post(`${API}/upload`, form)

      setStatus('analysing')
      await axios.post(`${API}/analyze/${upload.upload_id}`)

      // Poll status until complete or failed
      let attempts = 0
      while (attempts < 60) {
        await new Promise(r => setTimeout(r, 2000))
        const { data: s } = await axios.get(`${API}/status/${upload.upload_id}`)
        if (s.status === 'complete') {
          navigate(`/dashboard/${upload.upload_id}`)
          return
        }
        if (s.status === 'failed') {
          throw new Error('Analysis failed. Please try again.')
        }
        attempts++
      }
      throw new Error('Analysis timed out.')
    } catch (err) {
      setStatus('error')
      setErrorMsg(err.response?.data?.error || err.message || 'Something went wrong.')
    }
  }

  const isLoading = status === 'uploading' || status === 'analysing'

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.title}>Review Intelligence</h1>
        <p style={styles.subtitle}>Upload your weekly reviews CSV to get instant insights</p>

        <div
          style={{ ...styles.dropzone, ...(dragging ? styles.dropzoneDragging : {}), ...(file ? styles.dropzoneActive : {}) }}
          onClick={() => !isLoading && inputRef.current.click()}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv"
            style={{ display: 'none' }}
            onChange={e => handleFile(e.target.files[0])}
          />
          <div style={styles.dropzoneIcon}>
            {file ? '📄' : '⬆️'}
          </div>
          {file
            ? <p style={styles.fileName}>{file.name}</p>
            : <p style={styles.dropzoneText}>Drag & drop a CSV file here, or <span style={styles.link}>browse</span></p>
          }
          <p style={styles.dropzoneHint}>CSV files only</p>
        </div>

        {isLoading && (
          <div style={styles.progress}>
            <div style={styles.spinner} />
            <span style={styles.progressText}>
              {status === 'uploading' ? 'Uploading file…' : 'Analysing reviews with AI…'}
            </span>
          </div>
        )}

        {errorMsg && <p style={styles.error}>{errorMsg}</p>}

        <button
          style={{ ...styles.btn, ...(!file || isLoading ? styles.btnDisabled : {}) }}
          disabled={!file || isLoading}
          onClick={handleAnalyse}
        >
          {isLoading ? 'Processing…' : 'Analyse Reviews'}
        </button>
      </div>
    </div>
  )
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f0f4f8',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  card: {
    background: '#fff',
    borderRadius: 16,
    padding: '48px 40px',
    width: '100%',
    maxWidth: 520,
    boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
    textAlign: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 700,
    color: '#1a202c',
    margin: '0 0 8px',
  },
  subtitle: {
    color: '#718096',
    fontSize: 15,
    margin: '0 0 32px',
  },
  dropzone: {
    border: '2px dashed #cbd5e0',
    borderRadius: 12,
    padding: '40px 24px',
    cursor: 'pointer',
    transition: 'all 0.2s',
    marginBottom: 24,
    background: '#f7fafc',
  },
  dropzoneDragging: {
    borderColor: '#4299e1',
    background: '#ebf8ff',
  },
  dropzoneActive: {
    borderColor: '#48bb78',
    background: '#f0fff4',
  },
  dropzoneIcon: { fontSize: 40, marginBottom: 12 },
  dropzoneText: { color: '#4a5568', fontSize: 15, margin: '0 0 4px' },
  dropzoneHint: { color: '#a0aec0', fontSize: 13, margin: 0 },
  fileName: { fontWeight: 600, color: '#2d3748', fontSize: 15, margin: '0 0 4px' },
  link: { color: '#4299e1', textDecoration: 'underline' },
  btn: {
    width: '100%',
    padding: '14px',
    background: '#4299e1',
    color: '#fff',
    border: 'none',
    borderRadius: 8,
    fontSize: 16,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.2s',
  },
  btnDisabled: {
    background: '#bee3f8',
    cursor: 'not-allowed',
  },
  progress: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 16,
  },
  spinner: {
    width: 18,
    height: 18,
    border: '2px solid #bee3f8',
    borderTop: '2px solid #4299e1',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },
  progressText: { color: '#4a5568', fontSize: 14 },
  error: { color: '#e53e3e', fontSize: 14, marginBottom: 12 },
}
