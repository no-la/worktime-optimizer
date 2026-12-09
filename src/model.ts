export type Rule = { above: number; rest: number };
export type Params = { commute: number; target: number; minDays: number; maxDays: number; minWork: number; maxWork: number; step: number; rules: Rule[] };
export type Pattern = { work: number; days: number }[];
export type Solution = { days: number; rest: number; commute: number; cost: number; pattern: Pattern; multiple: boolean };
export type Result = { solutions: Solution[]; best?: Solution; multiple: boolean; error?: string };
export const defaults: Params = { commute: 30, target: 9600, minDays: 1, maxDays: 20, minWork: 60, maxWork: 600, step: 15, rules: [{ above: 360, rest: 45 }, { above: 480, rest: 60 }] };
// Each threshold is exclusive; at exactly 6h or 8h the previous band applies.
export function restFor(work: number, rules: Rule[]): number {
  return [...rules].sort((a,b) => a.above-b.above).reduce((rest,rule) => work > rule.above ? rule.rest : rest, 0);
}
export const efficiency = (work: number, commute: number, rules: Rule[]) => work / (work + restFor(work, rules) + 2*commute);
const gcd = (a: number,b: number): number => b ? gcd(b,a%b) : a;
export function validate(p: Params): string | undefined {
  if (![p.commute,p.target,p.minDays,p.maxDays,p.minWork,p.maxWork,p.step,...p.rules.flatMap(r=>[r.above,r.rest])].every(Number.isInteger)) return '時間は整数の分単位、出勤日数は整数で指定してください。';
  if (p.commute<0 || p.commute>240 || p.target<1 || p.target>44640 || p.minDays<1 || p.maxDays>31 || p.minDays>p.maxDays || p.minWork<1 || p.maxWork>1440 || p.minWork>p.maxWork || p.step<1 || p.step>240) return '入力範囲を確認してください。出勤日数は1〜31日、1日の勤務は1〜1,440分、刻み幅は1〜240分です。';
  if (p.rules.some(r=>r.above<0 || r.above>1440 || r.rest<0 || r.rest>1440) || new Set(p.rules.map(r=>r.above)).size !== p.rules.length) return '休憩ルールは重複しない境界（0〜1,440分）と休憩（0〜1,440分）で指定してください。';
}
export function optimize(p: Params): Result {
  const fail = (error: string): Result => ({ solutions: [], multiple: false, error });
  const invalid = validate(p); if (invalid) return fail(invalid);
  const works: number[] = []; for(let w=p.minWork;w<=p.maxWork;w+=p.step) works.push(w);
  const unit = works.reduce(gcd);
  if(p.target%unit) return fail('目標勤務時間と勤務時間の刻みが整合しません。目標または刻み幅を調整してください。');
  if(p.target<p.minDays*p.minWork || p.target>p.maxDays*works.at(-1)!) return fail('この制約では目標勤務時間を達成できません。勤務時間または出勤日数の範囲を広げてください。');
  const rests=works.map(w=>restFor(w,p.rules));
  const target=p.target/unit, width=target+1, size=(p.maxDays+1)*width;
  if(size*works.length>80_000_000 || size>2_000_000) return fail('計算範囲が大きすぎます。刻み幅を大きくするか、勤務時間・出勤日数の範囲を狭めてください。');
  const costs=new Float64Array(size).fill(Infinity), multi=new Uint8Array(size);
  // A base-(maxDays+1) signature uniquely identifies a multiset, ignoring day order.
  const signatures: (bigint | undefined)[]=new Array(size); const powers=works.map((_,i)=>BigInt(p.maxDays+1)**BigInt(i));
  const chosen=new Int16Array(size).fill(-1); costs[0]=0; signatures[0]=0n;
  for(let n=1;n<=p.maxDays;n++) {
    for(let s=n*works[0]/unit;s<=Math.min(target,n*works.at(-1)!/unit);s++) {
      const idx=n*width+s;
      for(let k=0;k<works.length;k++) {
        const w=works[k]/unit; if(w>s) break;
        const prev=(n-1)*width+s-w; if(!Number.isFinite(costs[prev])) continue;
        const cost=costs[prev]+rests[k];
        if(cost>costs[idx]) continue;
        const sig=signatures[prev]!+powers[k];
        if(cost<costs[idx]) { costs[idx]=cost; signatures[idx]=sig; chosen[idx]=k; multi[idx]=multi[prev]; }
        else if(sig!==signatures[idx] || multi[prev]) multi[idx]=1;
      }
    }
  }
  const solutions: Solution[]=[];
  for(let n=p.minDays;n<=p.maxDays;n++) {
    const idx=n*width+target; if(!Number.isFinite(costs[idx])) continue;
    let s=target; const counts=new Map<number,number>();
    for(let day=n;day>0;day--) { const k=chosen[day*width+s], w=works[k]; counts.set(w,(counts.get(w)??0)+1); s-=w/unit; }
    solutions.push({ days:n, rest:costs[idx], commute:2*n*p.commute, cost:costs[idx]+2*n*p.commute, pattern:[...counts].sort((a,b)=>b[0]-a[0]).map(([work,days])=>({work,days})), multiple:!!multi[idx] });
  }
  if(!solutions.length) return fail('この刻み幅と制約では、目標勤務時間にちょうど一致する解がありません。');
  const best=[...solutions].sort((a,b)=>a.cost-b.cost || a.days-b.days)[0];
  return { solutions, best, multiple:best.multiple || solutions.filter(s=>s.cost===best.cost).length>1 };
}
