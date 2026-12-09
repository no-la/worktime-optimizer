import { describe, it, expect } from 'vitest';
import { defaults, restFor, optimize, type Params } from './model';
const params = (override: Partial<Params> = {}): Params => ({...defaults,...override});
describe('exclusive rest boundaries',()=>{
  it.each([[360,0],[361,45],[480,45],[481,60]])('%i minutes → %i minutes', (w,r)=>expect(restFor(w,defaults.rules)).toBe(r));
  it('supports custom rules and exact thresholds',()=>{const rules=[{above:120,rest:20},{above:300,rest:80}]; expect(restFor(120,rules)).toBe(0);expect(restFor(121,rules)).toBe(20);expect(restFor(301,rules)).toBe(80);});
});
describe('exact optimization',()=>{
  it('finds the default optimum',()=>{const r=optimize(params());expect(r.best?.cost).toBe(1800);expect(r.best?.days).toBe(20);expect(r.best?.pattern).toEqual([{work:600,days:10},{work:360,days:10}]);expect(r.solutions.find(s=>s.days===16)?.cost).toBe(1920);expect(r.solutions.find(s=>s.days===16)?.pattern).toEqual([{work:600,days:16}]);});
  it('handles zero commute',()=>{const r=optimize(params({commute:0}));expect(r.best?.cost).toBe(600);expect(r.best?.days).toBe(20);expect(r.best?.pattern).toEqual([{work:600,days:10},{work:360,days:10}]);});
  it('rejects impossible targets and lattice mismatch',()=>{expect(optimize(params({target:13000})).error).toBeTruthy();expect(optimize(params({target:9601})).error).toContain('整合');});
  it('detects distinct tied patterns, without counting permutations',()=>{
    const base=params({target:180,minWork:60,maxWork:120,step:30,minDays:2,maxDays:2,rules:[],commute:0});
    expect(optimize(base).multiple).toBe(true);
    expect(optimize({...base,target:150}).multiple).toBe(false);
  });
  it('detects ties across day counts',()=>expect(optimize(params({target:120,minWork:60,maxWork:120,step:60,minDays:1,maxDays:2,rules:[],commute:0})).multiple).toBe(true));
  it('reconstructs feasible patterns for every day count',()=>{
    const p=params();for(const s of optimize(p).solutions){
      expect(s.pattern.reduce((v,x)=>v+x.days,0)).toBe(s.days);
      expect(s.pattern.reduce((v,x)=>v+x.work*x.days,0)).toBe(p.target);
      expect(s.pattern.reduce((v,x)=>v+restFor(x.work,p.rules)*x.days,0)).toBe(s.rest);
      for(const x of s.pattern){expect(x.work).toBeGreaterThanOrEqual(p.minWork);expect(x.work).toBeLessThanOrEqual(p.maxWork);expect((x.work-p.minWork)%p.step).toBe(0);}
    }
  });
  it('matches exhaustive enumeration on small inputs, including ties',()=>{
    for(const commute of [0,7])for(const target of [120,150,180,210,240,270,300,330]){
      const p=params({commute,target,minDays:1,maxDays:4,minWork:60,maxWork:120,step:30,rules:[{above:80,rest:15},{above:100,rest:30}]});
      const all: {days:number;cost:number;key:string}[]=[];
      const walk=(pattern:number[],sum:number,start:number)=>{if(sum===target&&pattern.length>=p.minDays) all.push({days:pattern.length,cost:pattern.reduce((s,w)=>s+restFor(w,p.rules)+2*commute,0),key:pattern.join(',')});if(pattern.length===p.maxDays)return;for(let w=start;w<=p.maxWork;w+=p.step)if(sum+w<=target)walk([...pattern,w],sum+w,w);};
      walk([],0,p.minWork);const r=optimize(p);
      for(let n=1;n<=4;n++){const valid=all.filter(x=>x.days===n);const cost=Math.min(...valid.map(x=>x.cost));const found=r.solutions.find(x=>x.days===n);if(!valid.length)expect(found).toBeUndefined();else{expect(found?.cost).toBe(cost);expect(found?.multiple).toBe(valid.filter(x=>x.cost===cost).length>1);}}
      const min=Math.min(...all.map(x=>x.cost));expect(r.best?.cost).toBe(min);expect(r.multiple).toBe(all.filter(x=>x.cost===min).length>1);
    }
  });
  it('accepts an offset grid and rejects unattainable sums',()=>{expect(optimize(params({target:130,minWork:65,maxWork:95,step:15,minDays:2,maxDays:2,rules:[]})).best?.pattern).toEqual([{work:65,days:2}]);expect(optimize(params({target:135,minWork:65,maxWork:95,step:15,minDays:2,maxDays:2})).error).toBeTruthy();});
});
