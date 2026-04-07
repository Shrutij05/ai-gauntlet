import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import axios from 'axios'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
} from 'recharts'

const API = 'http://localhost:8000'

const THEME_COLORS = {
  'Product Quality': '#4299e1',
  'Efficacy': '#48bb78',
  'Taste/Smell': '#ed8936',
  'Packaging': '#9f7aea',
  'Delivery': '#38b2ac',
  'Customer Service': '#f56565',
  'Pricing': '#ecc94b',
  'Other': '#a0aec0',
}

const SENTIMENT_COLORS = {
  Positive: '#48bb78',
  Negative: '#f56565',
  Neutral: '#a0aec0',
}

const SENTIMENT_ICONS = { Positive: '😊', Negative: '😞', Neutral: '😐' }

const PAGE_SIZE = 10

export default function Dashboard() {
  const { uploadId } = useParams()
  const navigate = useNavigate()

  const [results, setResults] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [filterTheme, setFilterTheme] = useState('All')
  const [filterSentiment, setFilterSentiment] = useState('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    async function load() {
      try {
        const [r, a] = await Promise.all([
          axios.get(`${API}/results/${uploadId}`),
          axios.get(`${API}/analytics/${uploadId}`),
        ])
        setResults(r.data)
        setAnalytics(a.data)
      } catch (err) {
        setError(err.response?.data?.error || 'Failed to load results.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [uploadId])

  if (loading) return <Spinner />
  if (error) return <ErrorMsg msg={error} />

  const themes = ['All', ...Object.keys(analytics.theme_distribution)]
  const sentiments = ['All', 'Positive', 'Negative', 'Neutral']

  const filtered = results.filter(r => {
    if (filterTheme !== 'All' && r.theme !== filterTheme) return false
    if (filterSentiment !== 'All' && r.sentiment !== filterSentiment) return false
    if (search && !r.review_text.toLowerCase().includes(search.toLowerCase()) &&
        !r.product.toLowerCase().includes(search.toLowerCase())) return false
    return true
  })

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE)
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const themeChartData = Object.entries(analytics.theme_distribution)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)

  const sentimentChartData = Object.entries(analytics.sentiment_breakdown)
    .map(([name, value]) => ({ name, value }))

  const positivePct = analytics.total > 0
    ? Math.round((analytics.sentiment_breakdown.Positive || 0) / analytics.total * 100)
    : 0

  const topTheme = themeChartData[0]?.name || '—'
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <div>
          <h1 style={styles.title}>Review Intelligence</h1>
          <span style={styles.meta}>{analytics.total} reviews analysed · {today}</span>
        </div>
        <button style={styles.newBtn} onClick={() => navigate('/')}>+ New Upload</button>
      </div>

      {/* Summary Cards */}
      <div style={styles.cards}>
        <Card label="Total Reviews" value={analytics.total} color="#4299e1" />
        <Card label="Positive Sentiment" value={`${positivePct}%`} color="#48bb78" />
        <Card label="Most Common Theme" value={topTheme} color="#9f7aea" small />
      </div>

      {/* Charts */}
      <div style={styles.charts}>
        <div style={styles.chartBox}>
          <h3 style={styles.chartTitle}>Theme Distribution</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={themeChartData} layout="vertical" margin={{ left: 16, right: 24 }}>
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}
                onClick={d => navigate(`/dashboard/${uploadId}/theme/${encodeURIComponent(d.name)}`)}>
                {themeChartData.map(entry => (
                  <Cell key={entry.name} fill={THEME_COLORS[entry.name] || '#a0aec0'} cursor="pointer" />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={styles.chartBox}>
          <h3 style={styles.chartTitle}>Sentiment Breakdown</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={sentimentChartData}
                dataKey="value"
                nameKey="name"
                cx="50%" cy="50%"
                innerRadius={60} outerRadius={100}
                paddingAngle={3}
              >
                {sentimentChartData.map(entry => (
                  <Cell key={entry.name} fill={SENTIMENT_COLORS[entry.name] || '#a0aec0'} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filter Bar */}
      <div style={styles.filterBar}>
        <select style={styles.select} value={filterTheme}
          onChange={e => { setFilterTheme(e.target.value); setPage(1) }}>
          {themes.map(t => <option key={t}>{t}</option>)}
        </select>
        <select style={styles.select} value={filterSentiment}
          onChange={e => { setFilterSentiment(e.target.value); setPage(1) }}>
          {sentiments.map(s => <option key={s}>{s}</option>)}
        </select>
        <input
          style={styles.searchInput}
          placeholder="Search reviews…"
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }}
        />
        <span style={styles.count}>{filtered.length} results</span>
      </div>

      {/* Table */}
      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              {['Product', 'Review', 'Theme', 'Sentiment', 'Key Phrases'].map(h => (
                <th key={h} style={styles.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paginated.length === 0
              ? <tr><td colSpan={5} style={styles.empty}>No reviews match your filters.</td></tr>
              : paginated.map(r => (
                <tr key={r.review_id} style={styles.tr}>
                  <td style={styles.td}>{r.product}</td>
                  <td style={{ ...styles.td, maxWidth: 320 }}>
                    <span title={r.review_text} style={styles.truncate}>{r.review_text}</span>
                  </td>
                  <td style={styles.td}>
                    <span
                      style={{ ...styles.badge, background: THEME_COLORS[r.theme] || '#a0aec0' }}
                      onClick={() => navigate(`/dashboard/${uploadId}/theme/${encodeURIComponent(r.theme)}`)}
                    >
                      {r.theme}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span title={r.sentiment}>{SENTIMENT_ICONS[r.sentiment]} {r.sentiment}</span>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.phrases}>{(r.key_phrases || []).join(', ')}</span>
                  </td>
                </tr>
              ))
            }
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={styles.pagination}>
          <button style={styles.pageBtn} disabled={page === 1} onClick={() => setPage(p => p - 1)}>← Prev</button>
          <span style={styles.pageInfo}>Page {page} of {totalPages}</span>
          <button style={styles.pageBtn} disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next →</button>
        </div>
      )}
    </div>
  )
}

function Card({ label, value, color, small }) {
  return (
    <div style={{ ...styles.card, borderTop: `4px solid ${color}` }}>
      <p style={styles.cardLabel}>{label}</p>
      <p style={{ ...styles.cardValue, fontSize: small ? 20 : 32 }}>{value}</p>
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

function ErrorMsg({ msg }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <p style={{ color: '#e53e3e', fontSize: 16 }}>{msg}</p>
    </div>
  )
}

const styles = {
  page: {
    minHeight: '100vh',
    background: '#f0f4f8',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    padding: '24px 32px',
    maxWidth: 1200,
    margin: '0 auto',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 24,
  },
  title: { fontSize: 24, fontWeight: 700, color: '#1a202c', margin: 0 },
  meta: { color: '#718096', fontSize: 14 },
  newBtn: {
    padding: '8px 16px', background: '#4299e1', color: '#fff',
    border: 'none', borderRadius: 8, cursor: 'pointer', fontSize: 14, fontWeight: 600,
  },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 },
  card: {
    background: '#fff', borderRadius: 12, padding: '20px 24px',
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)',
  },
  cardLabel: { color: '#718096', fontSize: 13, margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.05em' },
  cardValue: { color: '#1a202c', fontWeight: 700, margin: 0 },
  charts: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 },
  chartBox: {
    background: '#fff', borderRadius: 12, padding: '20px 24px',
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)',
  },
  chartTitle: { fontSize: 15, fontWeight: 600, color: '#2d3748', margin: '0 0 16px' },
  filterBar: {
    display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap',
  },
  select: {
    padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0',
    fontSize: 14, background: '#fff', color: '#2d3748', cursor: 'pointer',
  },
  searchInput: {
    padding: '8px 12px', borderRadius: 8, border: '1px solid #e2e8f0',
    fontSize: 14, flex: 1, minWidth: 200,
  },
  count: { color: '#718096', fontSize: 13, marginLeft: 'auto' },
  tableWrap: {
    background: '#fff', borderRadius: 12, overflow: 'hidden',
    boxShadow: '0 1px 8px rgba(0,0,0,0.06)', marginBottom: 16,
  },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: {
    textAlign: 'left', padding: '12px 16px', fontSize: 13, fontWeight: 600,
    color: '#718096', background: '#f7fafc', borderBottom: '1px solid #e2e8f0',
    textTransform: 'uppercase', letterSpacing: '0.05em',
  },
  tr: { borderBottom: '1px solid #f0f4f8' },
  td: { padding: '12px 16px', fontSize: 14, color: '#2d3748', verticalAlign: 'middle' },
  truncate: { display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  badge: {
    display: 'inline-block', padding: '3px 10px', borderRadius: 20,
    color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer',
  },
  phrases: { color: '#718096', fontSize: 13 },
  empty: { textAlign: 'center', padding: 32, color: '#a0aec0' },
  pagination: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 },
  pageBtn: {
    padding: '8px 16px', borderRadius: 8, border: '1px solid #e2e8f0',
    background: '#fff', cursor: 'pointer', fontSize: 14,
  },
  pageInfo: { color: '#718096', fontSize: 14 },
}
