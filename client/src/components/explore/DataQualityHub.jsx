import React, { useState } from 'react';

const SEV = {
  high:   { label: 'High',   icon: '🚨', color: 'var(--color-error)',   bg: 'var(--color-error-highlight)'   },
  medium: { label: 'Medium', icon: '⚠️', color: 'var(--color-warning)', bg: 'var(--color-warning-highlight)' },
  low:    { label: 'Low',    icon: 'ℹ️', color: 'var(--color-text-muted)', bg: 'var(--color-surface-offset)' }
};

function ScoreRing({ score }) {
  const R = 28, C = 2 * Math.PI * R;
  const fill = (score / 100) * C;
  const color = score >= 80 ? 'var(--color-success)' : score >= 50 ? 'var(--color-warning)' : 'var(--color-error)';
  return (
    <div style={{ position: 'relative', width: 72, height: 72, flexShrink: 0 }}>
      <svg width="72" height="72" viewBox="0 0 72 72" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="36" cy="36" r={R} fill="none" stroke="var(--color-border)" strokeWidth="5" />
        <circle cx="36" cy="36" r={R} fill="none" stroke={color} strokeWidth="5"
          strokeDasharray={`${fill} ${C - fill}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.6s ease' }} />
      </svg>
      <span style={{
        position: 'absolute', top: '50%', left: '50%',
        transform: 'translate(-50%,-50%)',
        fontSize: 'var(--text-sm)', fontWeight: 700, color
      }}>{score}</span>
    </div>
  );
}

function IssueCard({ issue, onFix, onView }) {
  const s = SEV[issue.severity];
  const [showSQL, setShowSQL] = useState(false);
  const impactRows = Number.isFinite(issue?.affectedRows) ? issue.affectedRows : null;
  const impactPct =
    typeof issue?.affectedPercentage === "string" || typeof issue?.affectedPercentage === "number"
      ? String(issue.affectedPercentage)
      : null;
  return (
    <div style={{
      background: 'var(--color-surface)', border: `1px solid ${s.color}33`,
      borderRadius: 'var(--radius-md)', padding: 'var(--space-3) var(--space-4)',
      display: 'flex', flexDirection: 'column', gap: 'var(--space-2)'
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        {/* Severity badge */}
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 600, padding: '2px 8px',
          borderRadius: 'var(--radius-full)', background: s.bg, color: s.color,
          whiteSpace: 'nowrap', flexShrink: 0, marginTop: 2
        }}>{s.icon} {s.label}</span>

        {/* Label + note */}
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', margin: '0 0 4px' }}>
            <span style={{ color: 'var(--color-text)' }}>{issue.column}</span>
            <span style={{ opacity: 0.5 }}> · </span>
            <span style={{ color: 'var(--color-text)' }}>{issue.issue}</span>
          </p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text)', margin: 0, lineHeight: 1.4 }}>
            {issue.description}
          </p>
          {(impactRows !== null || impactPct !== null) && (
            <div className="issue-impact">
              📊 Impact: {impactRows ?? "—"} rows ({impactPct ?? "—"}%)
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
          <button onClick={() => setShowSQL(v => !v)} style={{
            fontSize: 'var(--text-xs)', padding: '4px 10px',
            borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)',
            background: 'var(--color-surface-offset)', color: 'var(--color-text-muted)', cursor: 'pointer'
          }}>
            {showSQL ? 'Hide SQL' : 'View SQL'}
          </button>
          <button onClick={() => onFix(issue)} style={{
            fontSize: 'var(--text-xs)', padding: '4px 10px', borderRadius: 'var(--radius-sm)',
            border: 'none', background: s.color, color: '#fff', cursor: 'pointer', fontWeight: 600
          }}>
            Fix this →
          </button>
        </div>
      </div>

      {/* Expandable SQL preview */}
      {showSQL && (
        <pre style={{
          margin: 0, padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)',
          background: 'var(--color-surface-offset)', fontSize: 'var(--text-xs)',
          color: 'var(--color-text)', overflowX: 'auto', whiteSpace: 'pre-wrap',
          borderLeft: `3px solid ${s.color}`
        }}>
          {issue.sql}
        </pre>
      )}
    </div>
  );
}

/**
 * DataQualityHub
 * Props:
 *   qualityReport  — result of runQualityChecks() from dataQuality.js
 *   onRunQuery(sql, label?) — callback to push a query into the query engine
 */
export default function DataQualityHub({ qualityReport, onRunQuery }) {
  const [expanded, setExpanded] = useState(true);
  const [filter, setFilter] = useState('all');

  if (!qualityReport || !qualityReport.issues) {
    return <div>No data quality report available</div>;
  }

  if (!qualityReport?.issues?.length) {
    return (
      <div style={{
        background: 'var(--color-surface)', border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)', padding: 'var(--space-8)', textAlign: 'center'
      }}>
        <p style={{ fontSize: '2rem', margin: '0 0 var(--space-2)' }}>✅</p>
        <p style={{ fontWeight: 700, color: 'var(--color-text)', margin: '0 0 var(--space-1)' }}>No issues detected</p>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)', margin: 0 }}>
          Dataset looks clean and ready to query.
        </p>
      </div>
    );
  }

  const { issues, score, summary } = qualityReport;
  const filtered = filter === 'all' ? issues : issues.filter(i => i.severity === filter);

  const chips = [
    { key: 'all',    label: `All (${summary.total})` },
    { key: 'high',   label: `🚨 High (${summary.high})` },
    { key: 'medium', label: `⚠️ Medium (${summary.medium})` },
    { key: 'low',    label: `ℹ️ Low (${summary.low})` }
  ];

  return (
    <div style={{
      background: 'var(--color-surface)', border: '1px solid var(--color-border)',
      borderRadius: 'var(--radius-lg)', overflow: 'hidden'
    }}>
      {/* ── Header (click to collapse) ── */}
      <div onClick={() => setExpanded(e => !e)} style={{
        padding: 'var(--space-4) var(--space-5)', cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'var(--color-surface-2)',
        borderBottom: expanded ? '1px solid var(--color-border)' : 'none'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <ScoreRing score={score} />
          <div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--color-text)' }}>
              Data Quality Report
            </p>
            <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
              {summary.total} issue{summary.total !== 1 ? 's' : ''} —
              <span style={{ color: 'var(--color-error)' }}> {summary.high} high</span> ·
              <span style={{ color: 'var(--color-warning)' }}> {summary.medium} medium</span> ·
              <span> {summary.low} low</span>
            </p>
          </div>
        </div>
        <span style={{ color: 'var(--color-text-muted)' }}>{expanded ? '▲' : '▼'}</span>
      </div>

      {/* ── Body ── */}
      {expanded && (
        <div style={{ padding: 'var(--space-4) var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {/* Filter chips */}
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {chips.map(({ key, label }) => (
              <button key={key} onClick={() => setFilter(key)} style={{
                fontSize: 'var(--text-xs)', padding: '4px 12px',
                borderRadius: 'var(--radius-full)', cursor: 'pointer',
                border: '1px solid var(--color-border)',
                background: filter === key ? 'var(--color-primary)' : 'var(--color-surface-offset)',
                color: filter === key ? '#fff' : 'var(--color-text-muted)',
                fontWeight: filter === key ? 600 : 400
              }}>{label}</button>
            ))}
          </div>

          {/* Issue cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {filtered.map((issue, i) => (
              <IssueCard
                key={issue.id || i}
                issue={issue}
                onFix={iss => onRunQuery?.(iss.sql)}
                onView={query => onRunQuery?.(query)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
