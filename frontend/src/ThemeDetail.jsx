import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const API = 'http://localhost:8000'

const SENTIMENT_COLORS = { Positive: '#48bb78', Negative: '#f56565', Neutral: '#a0aec0' }
const SENTIMENT_ICONS = { Positive: '😊', Negative: '😞', Neutral: '😐' }

export default function ThemeDetail() {
  const { uploadId, theme } = useParams()
  const navigate = useNavigate()
  const decodedTheme = decodeURIComponent(theme)

  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const { data } = await axios.get(`${API}/results/${uploadId}`)
        setReviews(data.filter(r => r.theme === decodedTheme))
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load results.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [uploadId, decodedTheme])

  if (loading) return <Spinner />
  if (error) return <p style={{ color: '#e53e3e', padding: 32 }}>{error}</p>

  const sentimentCounts = reviews.reduce((acc, r) => {
    acc[r.sentiment] = (acc[r.sentiment] || 0) + 1
    return acc
  }, {})

  const sentimentChartData = Object.entries(sentimentCounts).map(([name, value]) => ({ name, value }))

  return (
    <div style={styles.page}>
      <button style={styles.backBtn} onClick={() => navigate(`/dashboard/${uploadId}`)}>
        ← Back to Dashboard
      </button>

      <div style={styles.header}>
        <h1 style={styles.title}>{decodedTheme}</h1>
        <span style={styles.count}>{reviews.length} reviews</span>
      </div>

      <div style={styles.chartBox}>
        <h3 style={styles.chartTitle}>Sentiment Distribution</h3>
        <div style={styles.sentimentRow}>
          {Object.entries(sentimentCounts).map(([s, c]) => (
            <div key={s} style={{ ...styles.sentimentCard, borderTop: `4px solid ${SENTIMENT_COLORS[s]}` }}>
              <span style={styles.sentimentIcon}>{SENTIMENT_ICONS[s]}</span>
              <span style={styles.sentimentLabel}>{s}</span>
              <span style={styles.sentimentCount}>{c}</span>
            </div>
          ))}
        </div>
        {sentimentChartData.length > 0 && (
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={sentimentChartData} dataKey="value" nameKey="name"
                cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={3}>
                {sentimentChartData.map(entry => (
                  <Cell key={entry.name} fill={SENTIMENT_COLORS[entry.name] || '#a0aec0'} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>

      <div style={styles.reviewList}>
        <h3 style={styles.chartTitle}>All Reviews</h3>
        {reviews.length === 0
          ? <p style={{ color: '#a0aec0' }}>No reviews for this theme.</p>
          : reviews.map(r => (
            <div key={r.review_id} style={styles.reviewCard}>
              <div style={styles.reviewMeta}>
                <span style={styles.product}>{r.product}</span>
                <span style={styles.date}>{r.date}</span>
                <span style={{ marginLeft: 'auto' }}>
                  {SENTIMENT_ICONS[r.sentiment]}{' '}
                  <span style={{ color: SENTIMENT_COLORS[r.sentiment], fontWeight: 600 }}>{r.sentiment}</span>
                </span>
              </div>
              <p style={styles.reviewText}>{r.review_text}</p>
              {r.key_phrases?.length > 0 && (
                <div style={styles.phrases}>
                  {r.key_phrases.map(p => (
                    <span key={p} style={styles.phrase}>{p}</span>
                  ))}
                </div>
              )}
            </div>
          ))
        }
      </div>
    </div>
  )
}

function Spinner() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div style={{ width: 40, height: 40, border: '4px solid #bee3f8', borderTop: '4px solid #4299e1', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
    </div>
  )
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f0f4f8',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    padding: '24px 32px',
    maxWidth: 900,
    margin: '0 auto',
  },
  backBtn: {
    background: 'none', border: 'none', color: '#4299e1',
    fontSize: 14, cursor: 'pointer', padding: '0 0 16px', fontWeight: 600,
  },
  header: { display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 },
  title: { fontSize: 26, fontWeight: 700, color: '#1a202c', margin: 0 },
  count: {
    background: '#4299e1', color: '#fff', borderRadius: 20,
    padding: '4px 14px', fontSize: 14, fontWeight: 600,
  },
  chartBox: {
    background: '#fff', borderRadius: 12, padding: '20px 24px',
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)', marginBottom: 24,
  },
  chartTitle: { fontSize: 15, fontWeight: 600, color: '#2d3748', margin: '0 0 16px' },
  sentimentRow: { display: 'flex', gap: 16, marginBottom: 16 },
  sentimentCard: {
    flex: 1, background: '#f7fafc', borderRadius: 10,
    padding: '16px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 4,
  },
  sentimentIcon: { fontSize: 24 },
  sentimentLabel: { color: '#718096', fontSize: 13 },
  sentimentCount: { fontSize: 24, fontWeight: 700, color: '#1a202c' },
  reviewList: {
    background: '#fff', borderRadius: 12, padding: '20px 24px',
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)',
  },
  reviewCard: {
    borderBottom: '1px solid #f0f4f8', paddingBottom: 16, marginBottom: 16,
  },
  reviewMeta: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 },
  product: { fontWeight: 600, color: '#2d3748', fontSize: 14 },
  date: { color: '#a0aec0', fontSize: 13 },
  reviewText: { color: '#4a5568', fontSize: 15, margin: '0 0 8px', lineHeight: 1.6 },
  phrases: { display: 'flex', gap: 8, flexWrap: 'wrap' },
  phrase: {
    background: '#ebf8ff', color: '#2b6cb0', borderRadius: 20,
    padding: '2px 10px', fontSize: 12, fontWeight: 500,
  },
}
