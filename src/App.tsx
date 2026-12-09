import { useEffect, useState } from 'react';
import { defaults, efficiency, restFor, validate, type Params, type Result, type Rule } from './model';

const num = (m: number) => (m / 60).toLocaleString('ja-JP', { maximumFractionDigits: 2 });
const fmt = (m: number) => m % 60 ? `${Math.floor(m / 60)}時間${m % 60}分` : `${m / 60}時間`;
const pct = (n: number) => (n * 100).toFixed(1);

const signedHours = (delta: number) => delta === 0 ? '±0h' : `${delta > 0 ? '−' : '＋'}${num(Math.abs(delta))}h`;

function Field({ label, value, onChange, min = 0, max = 1440, step = 1, unit = '分', slider = false, sliderMin, sliderMax, sliderStep }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number | 'any'; unit?: string; slider?: boolean; sliderMin?: number; sliderMax?: number; sliderStep?: number;
}) {
  const sMin = sliderMin ?? min, sMax = sliderMax ?? max, sStep = sliderStep ?? (typeof step === 'number' ? step : 1);
  return <label className="field"><span>{label}</span><div className="input-row"><input aria-label={label} type="number" min={min} max={max} step={step} value={value} onChange={e => onChange(e.target.valueAsNumber || 0)} /><span>{unit}</span></div>{slider && <input aria-label={`${label} スライダー`} type="range" min={sMin} max={sMax} step={sStep} value={Math.min(sMax, Math.max(sMin, value))} onChange={e => onChange(+e.target.value)} />}</label>;
}

function Stack({ work, rest, commute, max, label }: { work: number; rest: number; commute: number; max: number; label: string }) {
  const total = work + rest + commute;
  return <div className="stack-row"><div className="stack-label"><span>{label}</span><strong>{num(total)}<small> 時間</small></strong></div><div className="stack-track" aria-label={`${label}：勤務${fmt(work)}、通勤${fmt(commute)}、休憩${fmt(rest)}`}><div className="stack" style={{ width: `${total / max * 100}%` }}>{[[work, 'work'], [commute, 'commute'], [rest, 'rest']].map(([v, c]) => <span key={c} className={String(c)} style={{ width: `${Number(v) / total * 100}%` }} />)}</div></div><div className="stack-details">勤務 {num(work)}h <span>通勤 {num(commute)}h</span><span>休憩 {num(rest)}h</span></div></div>;
}

function EfficiencyChart({ p }: { p: Params }) {
  const [hover, setHover] = useState(480);
  const lo = p.minWork, hi = Math.max(lo + 1, p.maxWork);
  const x = (w: number) => 58 + (w - lo) / (hi - lo) * 650, y = (e: number) => 244 - e * 210;
  const breaks = [...new Set(p.rules.map(r => r.above))].filter(t => t >= lo && t < hi).sort((a, b) => a - b);
  const segments: number[][] = []; let start = lo;
  for (const b of [...breaks, hi]) { if (b >= start) segments.push([start, b]); start = b + 1; }
  const peaks = segments.map(([, b]) => ({ w: b, e: efficiency(b, p.commute, p.rules) }));
  const best = Math.max(...peaks.map(a => a.e)), current = Math.max(lo, Math.min(hi, hover));
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.round(lo + Math.max(0, Math.min(1, (e.clientX - r.left - 58 * r.width / 740) / (650 * r.width / 740))) * (hi - lo)));
  };
  return <><div className="chart-heading"><div><h2>1日の時間効率</h2><p>休憩の境界で、効率が変わる。</p></div><span className="chart-unit">実勤務 / 総拘束時間</span></div>
    <svg className="eff-chart" viewBox="0 0 740 290" role="img" aria-label="勤務時間ごとの時間効率。不連続点は線を分割。下のスライダーでも任意の時間を確認できます。" onPointerMove={point} onPointerDown={point}>
      {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1="58" x2="708" y1={y(v)} y2={y(v)} className="grid" /><text x="44" y={y(v) + 5} textAnchor="end">{v * 100}%</text></g>)}
      {segments.map(([a, b], i) => {
        const points = []; for (let w = a; w <= b; w += Math.max(1, Math.floor((b - a) / 80))) points.push(`${x(w)},${y(efficiency(w, p.commute, p.rules))}`);
        points.push(`${x(b)},${y(efficiency(b, p.commute, p.rules))}`);
        return <polyline key={i} points={points.join(' ')} className="eff-line" />;
      })}
      {breaks.map(b => <g key={b}><line x1={x(b)} x2={x(b)} y1="34" y2="244" className="boundary" /><circle cx={x(b + 1)} cy={y(efficiency(b + 1, p.commute, p.rules))} r="4" className="open-point" /></g>)}
      {peaks.map(a => <g key={a.w}><circle cx={x(a.w)} cy={y(a.e)} r={a.e === best ? 6 : 4} className={a.e === best ? 'best-point' : 'peak-point'} /><title>{fmt(a.w)}：{pct(a.e)}% {a.e === best ? '大域最大' : '区間最大'}</title></g>)}
      {Array.from({ length: 6 }, (_, i) => lo + (hi - lo) * i / 5).map(w => <text key={w} x={x(w)} y="274" textAnchor="middle">{num(Math.round(w))}h</text>)}
      <line x1={x(current)} x2={x(current)} y1="30" y2="244" className="cursor-line" /><circle cx={x(current)} cy={y(efficiency(current, p.commute, p.rules))} r="5" className="cursor-point" />
    </svg><div className="chart-inspector"><strong>{fmt(current)}勤務 <span>{pct(efficiency(current, p.commute, p.rules))}%</span></strong><div>休憩 {restFor(current, p.rules)}分 · 往復通勤 {p.commute * 2}分 · 拘束 {fmt(current + restFor(current, p.rules) + p.commute * 2)}</div></div>
    <input className="inspect-slider" type="range" aria-label="グラフで確認する勤務時間" min={lo} max={hi} value={current} onChange={e => setHover(+e.target.value)} />
    <div className="peaks">{peaks.map(a => <span key={a.w} className={a.e === best ? 'global' : ''}>{a.e === best ? '大域最大' : '区間最大'} {fmt(a.w)} / {pct(a.e)}%</span>)}</div><p className="fine">点は休憩区間の最大値。分単位で評価し、休憩の切り替わりを線でつないでいません。</p></>;
}

export default function App() {
  const [p, setP] = useState<Params>(defaults), [result, setResult] = useState<Result>(), [busy, setBusy] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');
  const [current, setCurrent] = useState({ days: 20, work: 480, rest: 60 });
  const [selected, setSelected] = useState<number>();
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
  useEffect(() => {
    setBusy(true); setResult(undefined); setSelected(undefined);
    const invalid = validate(p); if (invalid) { setResult({ solutions: [], multiple: false, error: invalid }); setBusy(false); return; }
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => worker.postMessage(p), 120);
    worker.onmessage = e => { setResult(e.data); setBusy(false); };
    worker.onerror = () => { setResult({ solutions: [], multiple: false, error: '計算に失敗しました。入力範囲を狭めて再試行してください。' }); setBusy(false); };
    return () => { clearTimeout(timer); worker.terminate(); };
  }, [p]);
  const update = (key: keyof Omit<Params, 'rules'>, value: number) => setP(q => ({ ...q, [key]: value }));
  const changeRule = (i: number, key: keyof Rule, value: number) => setP(q => ({ ...q, rules: q.rules.map((r, j) => i === j ? { ...r, [key]: value } : r) }));
  const best = result?.best, cw = current.days * current.work, cr = current.days * current.rest, cc = current.days * p.commute * 2, same = cw === p.target;
  const validCurrent = Number.isInteger(current.days) && current.days >= 1 && current.days <= 31 && Number.isInteger(current.work) && current.work > 0 && current.work <= 1440 && Number.isInteger(current.rest) && current.rest >= 0 && current.rest <= 1440;
  const saved = best ? cr + cc - best.cost : 0, improved = best ? p.target / (p.target + best.cost) - cw / (cw + cr + cc) : 0;
  const shown = result?.solutions.find(s => s.days === selected) ?? best;
  return <div className="shell"><header><a className="brand" href="#"><span className="brand-symbol">余</span><span>余白<small>WORKTIME LAB</small></span></a><div className="header-right"><span className="local-badge">ブラウザ内で完結</span><button className="theme" onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')} aria-label="カラーモード切り替え">{theme === 'system' ? '◐ 自動' : theme === 'light' ? '☀ ライト' : '☾ ダーク'}</button></div></header>
    <div className="intro"><div className="eyebrow">勤務時間最適化シミュレーター</div><h1>働く時間は、そのまま。<br /><span>自由な時間を、もっと。</span></h1><p>通勤と休憩を見直して、同じ勤務時間の先にある余白を探す。</p></div>
    <main><aside className="settings"><div className="section-title"><h2>シミュレーション条件</h2><button className="text-button" onClick={() => setP({ ...defaults, rules: defaults.rules.map(r => ({ ...r })) })}>初期値に戻す</button></div>
      <Field label="片道の通勤時間" value={p.commute} onChange={v => update('commute', v)} max={240} slider />
      <Field label="月間の目標勤務時間" value={Number((p.target / 60).toFixed(4))} onChange={v => update('target', Math.round(v * 60))} min={0.25} max={744} step="any" unit="時間" slider sliderMin={20} sliderMax={240} sliderStep={1} />
      <div className="field-group"><h3>出勤日数の範囲</h3><div className="field-pair"><Field label="最小日数" value={p.minDays} onChange={v => update('minDays', v)} min={1} max={31} unit="日" /><Field label="最大日数" value={p.maxDays} onChange={v => update('maxDays', v)} min={1} max={31} unit="日" /></div></div>
      <div className="field-group"><h3>1日の実勤務時間</h3><div className="field-pair"><Field label="最小勤務" value={p.minWork} onChange={v => update('minWork', v)} min={1} /><Field label="最大勤務" value={p.maxWork} onChange={v => update('maxWork', v)} min={1} /></div><Field label="勤務時間の刻み幅" value={p.step} onChange={v => update('step', v)} min={1} max={240} /><p className="fine">最小勤務から指定の分数ずつ増やした候補で、目標時間に厳密に一致させます。</p></div>
      <details className="rules"><summary>休憩時間のルール <span>カスタマイズ</span></summary><p className="fine">境界を「超える」と休憩を切り替えます。最初の境界以下は0分。境界0分で一律休憩も設定できます。</p>{p.rules.map((r, i) => <div key={i} className="rule-row"><Field label={`境界${i + 1}（超）`} value={r.above} onChange={v => changeRule(i, 'above', v)} /><Field label={`休憩${i + 1}`} value={r.rest} onChange={v => changeRule(i, 'rest', v)} /><button aria-label={`休憩ルール${i + 1}を削除`} className="remove" onClick={() => setP(q => ({ ...q, rules: q.rules.filter((_, j) => j !== i) }))}>×</button></div>)}<button className="text-button" onClick={() => setP(q => ({ ...q, rules: [...q.rules, { above: Math.min(1440, Math.max(0, ...q.rules.map(r => r.above)) + 60), rest: 60 }] }))}>＋ ルールを追加</button><p className="fine">初期値：6時間以下 0分／6時間超〜8時間以下 45分／8時間超 60分</p></details>
      <div className="privacy"><span>◎</span><p>入力データは送信されません。<br />計算はすべてお使いの端末で。</p></div></aside>
      <div className="results" aria-busy={busy}><section className="hero-result" aria-live="polite"><div className="eyebrow">{busy ? '最適なパターンを計算中' : same && validCurrent ? 'あなたに戻る、月の自由時間' : '同じ実勤務時間で比較しましょう'}</div>
        {busy ? <div className="hero-number loading">計算中<span>…</span></div> : result?.error ? <div className="error"><h2>条件を調整してください</h2><p>{result.error}</p></div> : best && <><div className="hero-number">{same && validCurrent ? <>{saved < 0 ? '−' : ''}{num(Math.abs(saved))}<span>時間<span className="per-month"> / 月</span></span></> : <>{num(best.cost + p.target)}<span>時間<span className="per-month"> 総拘束 / 月</span></span></>}</div><p className="hero-caption">{same && validCurrent ? (saved === 0 ? <>現在の働き方はすでに最小コストと同等です（年間換算 <strong>0時間</strong>）。</> : <>年間換算 <strong>{num(Math.abs(saved) * 12)}時間</strong> の{saved > 0 ? '余白' : '拘束増'}。{saved < 0 ? '現在の入力条件の方が拘束時間は短くなっています。' : '通勤と休憩の合計を最小にした場合。'}</>) : <>現在：{fmt(cw)} ／ 目標：{fmt(p.target)}。実勤務時間が異なるため、削減効果は表示しません。</>}</p><div className="hero-bottom"><span>最適な出勤日数 <strong>{best.days}日</strong></span><span>時間効率 <strong>{pct(p.target / (p.target + best.cost))}%</strong></span><span className="exact-badge">整数分の厳密解</span></div></>}
      </section>
        <section className="plot-section"><EfficiencyChart p={validate(p) ? defaults : p} /></section>
        <section className="monthly"><div className="chart-heading"><div><h2>出勤日数で、どう変わる？</h2><p>目標を満たす、通勤＋休憩の最小時間。</p></div><span className="chart-unit">バーを選んで内訳を確認</span></div>
          {result?.solutions.length ? <><div className="day-bars">{Array.from({ length: p.maxDays - p.minDays + 1 }, (_, i) => p.minDays + i).map(n => {
            const s = result.solutions.find(s => s.days === n), max = Math.max(...result.solutions.map(s => s.cost), 1);
            return <button key={n} className={`day-bar ${s?.cost === best?.cost ? 'optimal' : ''} ${shown?.days === n ? 'selected' : ''}`} disabled={!s} aria-label={`${n}日 ${s ? `コスト${fmt(s.cost)}` : '達成不可'}`} aria-pressed={shown?.days === n} onClick={() => setSelected(n)}><div className="bar-value">{s ? num(s.cost) : '—'}</div><div className="bar-well"><span style={{ height: s ? `${Math.max(3, s.cost / max * 100)}%` : '0%' }} /></div><span className="day-label">{n}</span></button>;
          })}</div><div className="bar-axis"><span>月間コスト（時間）</span><span>出勤日数（日） · — 達成不可</span></div>
            {shown && <div className="pattern"><div className="pattern-title"><strong>{shown.days}日の勤務パターン</strong><span>{shown.cost === best?.cost ? '最小コスト' : 'この日数での最小コスト'}</span></div><div className="pattern-pills">{shown.pattern.map(x => <span key={x.work}>{fmt(x.work)} <b>× {x.days}日</b></span>)}</div><dl className="metrics"><div><dt>実勤務</dt><dd>{num(p.target)}<small>h</small></dd></div><div><dt>通勤</dt><dd>{num(shown.commute)}<small>h</small></dd></div><div><dt>休憩</dt><dd>{num(shown.rest)}<small>h</small></dd></div><div><dt>総拘束</dt><dd>{num(p.target + shown.cost)}<small>h</small></dd></div><div><dt>時間効率</dt><dd>{pct(p.target / (p.target + shown.cost))}<small>%</small></dd></div></dl></div>}
            <p className="fine">{result.multiple ? '同率の最適解が複数あります。' : '最適な勤務パターンは一意です（日の順序を除く）。'} 同率時は出勤日数が少ない解を優先し、同じ日数では短い勤務候補から探索して最初に見つかった代表例を表示します。{shown?.multiple ? ' 選択中の日数でも同率パターンが複数あります。' : ''}</p></> : <p className="empty">{busy ? '計算中…' : '達成可能な出勤日数がありません。'}</p>}
          <p className="insight">出勤をまとめると往復の通勤は減ります。一方、休憩の境界を超えるとコストが増えるため、出勤日数だけで最適な働き方は決まりません。</p></section>
        <section className="comparison"><div className="chart-heading"><div><h2>今の働き方と比べる</h2><p>いつもの1日を入力してください。</p></div><div className="legend"><span className="work">実勤務</span><span className="commute">通勤</span><span className="rest">休憩</span></div></div><div className="current-inputs"><Field label="現在の出勤日数" value={current.days} min={1} max={31} unit="日" onChange={days => setCurrent(c => ({ ...c, days }))} /><Field label="現在の1日の実勤務" value={current.work} min={1} onChange={work => setCurrent(c => ({ ...c, work }))} /><Field label="現在の1日の休憩" value={current.rest} onChange={rest => setCurrent(c => ({ ...c, rest }))} /></div><p className="fine">通勤は上の共通設定を使用。現在の休憩は実態に合わせた手入力値です。</p>
          {!validCurrent ? <p className="notice">現在の勤務を有効な分数と1〜31日の整数で入力してください。</p> : best && <><Stack label="現在" work={cw} rest={cr} commute={cc} max={Math.max(cw + cr + cc, p.target + best.cost, 1)} /><Stack label="最適化後" work={p.target} rest={best.rest} commute={best.commute} max={Math.max(cw + cr + cc, p.target + best.cost, 1)} />{same ? <div className="delta-row"><div><span>通勤の増減</span><strong>{signedHours(cc - best.commute)}</strong></div><div><span>休憩の増減</span><strong>{signedHours(cr - best.rest)}</strong></div><div><span>時間効率の改善</span><strong>{Math.abs(improved) < 1e-6 ? '±0.0' : `${improved > 0 ? '＋' : '−'}${Math.abs(improved * 100).toFixed(1)}`}<small> pt</small></strong></div></div> : <p className="notice">実勤務時間が一致していません。削減時間・効率改善・コスト増減は比較しません。現在の勤務時間を調整すると比較できます。</p>}</>}
        </section></div></main>
    <footer><div className="footer-brand">余白 <span>時間の使い方に、もうひとつの視点を。</span></div><p>ここでの「効率」は実勤務時間 ÷ 総拘束時間です。仕事の生産性や成果を表すものではありません。</p><p>算出結果は法的・制度的な実行可能性を保証しません。週の労働時間制限、時間外労働、就業規則、疲労、健康への影響は最適化の対象外です。長時間勤務を推奨するツールではありません。年間換算は月間差の12倍の概算です。</p><a href="https://github.com/no-la/worktime-optimizer" target="_blank" rel="noreferrer">ソースコード・計算モデル</a></footer>
  </div>;
}
