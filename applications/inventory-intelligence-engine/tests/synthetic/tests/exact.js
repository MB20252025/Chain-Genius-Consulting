// Exact distributions for the revised fidelity test (FID-1R, approved in principle 5 Dec 2026).
// Every probability here is either a closed form (normal and lognormal CDFs, binomial and Poisson-binomial counts, sums of
// independent integer variables by convolution) or, for the generator's negative-binomial draws, a one-dimensional numerical
// integral whose accuracy is checked in tools/check-exact.js. Group tests whose observations are not independent use Freedman's
// martingale inequality, which holds under any dependence on the past.
'use strict';
const St=require('./stats');
const Phi=St.Phi;
// ---- discrete distributions as {off, p:Float64Array}: P(X = off + i) = p[i] --------------------------------------------------
const dist=(off,p)=>({off,p});
const point=v=>dist(v,Float64Array.of(1));
function convolve(a,b){const p=new Float64Array(a.p.length+b.p.length-1);for(let i=0;i<a.p.length;i++){const x=a.p[i];if(!x)continue;for(let j=0;j<b.p.length;j++)p[i+j]+=x*b.p[j]}return dist(a.off+b.off,p)}
function power(a,n){let r=point(0),b=a;while(n>0){if(n&1)r=convolve(r,b);n>>=1;if(n)b=convolve(b,b)}return r}
function trim(a,eps){let i=0,j=a.p.length-1;let lo=0,hi=0;while(i<j&&lo+a.p[i]<eps){lo+=a.p[i];i++}while(j>i&&hi+a.p[j]<eps){hi+=a.p[j];j--}return {d:dist(a.off+i,a.p.slice(i,j+1)),cut:lo+hi}}
const bern=p=>dist(0,Float64Array.of(1-p,p));
// sum of independent Bernoullis with integer weights w_i (weights may be negative)
function weightedBernoulli(ps,ws){let lo=0,hi=0;ws.forEach(w=>{if(w<0)lo+=w;else hi+=w});const p=new Float64Array(hi-lo+1);p[-lo]=1;
  ps.forEach((q,i)=>{const w=ws[i];if(!w)return;const n=new Float64Array(p.length);for(let s=0;s<p.length;s++){const v=p[s];if(!v)continue;n[s]+=v*(1-q);n[s+w]+=v*q}p.set(n)});return dist(lo,p)}
const poissonBinomial=ps=>weightedBernoulli(ps,ps.map(()=>1));
function mean(a){let m=0;a.p.forEach((x,i)=>m+=x*(a.off+i));return m}
// central acceptance region [lo, hi] with P(X<lo) <= alpha/2 and P(X>hi) <= alpha/2; returns the exact false-failure probability
function region(a,alpha){let i=0,lo=0;while(i<a.p.length&&lo+a.p[i]<=alpha/2){lo+=a.p[i];i++}let j=a.p.length-1,hi=0;while(j>=0&&hi+a.p[j]<=alpha/2){hi+=a.p[j];j--}
  return {lo:a.off+i,hi:a.off+j,f:lo+hi}}
// ---- one draw of the generator, as an integer distribution ------------------------------------------------------------------
// value = max(floor, round(X)) for continuous X with CDF F, restricted to [a, b] beyond which the mass is below 1e-15
function rounded(F,floor,a,b){const k0=Math.max(floor,Math.floor(a)),k1=Math.max(k0,Math.ceil(b));const p=new Float64Array(k1-k0+1);
  for(let k=k0;k<=k1;k++)p[k-k0]=(k===floor?F(k+0.5):F(k+0.5)-F(k-0.5));const s=p.reduce((x,y)=>x+y,0);p[p.length-1]+=Math.max(0,1-s);return dist(k0,p)}
// generator: Math.max(floor, Math.round(mu*(1+sd*N)))  (normal noise, supplier lead times)
const roundedNormal=(mu,sd,floor)=>rounded(x=>Phi((x-mu)/sd),floor,mu-9*sd,mu+9*sd);
// generator: Math.max(floor, Math.round(T.LN(mu,cv)))
function roundedLognormal(mu,cv,floor){const s=Math.sqrt(Math.log(1+cv*cv)),m=Math.log(mu)-s*s/2;return rounded(x=>x<=0?0:Phi((Math.log(x)-m)/s),floor,0,Math.exp(m+9*s))}
const cdfNormalRounded=(mu,sd,floor)=>x=>x<floor?0:Phi((x+0.5-mu)/sd);   // P(max(floor,round(X)) <= x), x integer
// ---- the generator's negative binomial (rng.js NB): lambda ~ Gamma(k, theta = mu/k), then Poisson(lambda), where the generator's
// Poisson is exact (Knuth) for lambda <= 500 and max(0, round(lambda + sqrt(lambda) N)) above. So
//   P(X <= x) = P(N <= x, lambda <= 500) + integral over lambda > 500 of gamma(lambda) Phi((x + 0.5 - lambda) / sqrt(lambda)).
// The first part is closed-form: sum over j <= x of NBpmf(j) * P(Gamma(k + j, theta/(1+theta)) <= 500). The second is a smooth
// one-dimensional integral (composite Simpson, N panels; convergence checked in tools/check-exact.js).
function lgam(x){const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(const q of c)s+=q/++y;return -t+Math.log(2.5066282746310005*s/x)}
function gammaP(a,x){return x<=0?0:1-St.gammq(a,x)}
function gammaInv(a,u){let lo=0,hi=Math.max(1,a);while(gammaP(a,hi)<u)hi*=2;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(gammaP(a,m)<u)lo=m;else hi=m;if(hi-lo<1e-12*Math.max(1,hi))break}return (lo+hi)/2}
function nbCdf(mu,cv,N){N=N||20000;const ex=cv*cv-1/mu;if(ex<=0)return x=>pois(mu,x);
  const k=1/ex,th=mu/k,A=500,lp=Math.log(1/(1+th)),lq=Math.log(th/(1+th)),sc=th/(1+th),cache=[];
  const pre=[];   // prefix sums of NBpmf(j) * P(Gamma(k+j) <= 500), built once as far as needed
  const low=x=>{for(let j=pre.length;j<=x;j++){const w=Math.exp(lgam(k+j)-lgam(k)-lgam(j+1)+k*lp+j*lq),v=w<1e-300&&j>k*th?0:w*gammaP(k+j,A/sc);pre.push((j?pre[j-1]:0)+v)}return pre[x]};
  const top=th*gammaInv(k,1-1e-15),dens=l=>Math.exp((k-1)*Math.log(l)-l/th-lgam(k)-k*Math.log(th));
  const high=x=>{if(top<=A)return 0;const n=2*Math.ceil(N/2),h=(top-A)/n;let s=0;for(let i=0;i<=n;i++){const l=A+i*h,w=i===0||i===n?1:i%2?4:2;s+=w*dens(l)*Phi((x+0.5-l)/Math.sqrt(l))}return s*h/3};
  return x=>{if(x<0)return 0;if(cache[x]===undefined)cache[x]=Math.min(1,low(x)+high(x));return cache[x]}}
function pois(l,x){if(!(l>0))return x>=0?1:0;if(l>500)return x<0?0:Phi((x+0.5-l)/Math.sqrt(l));return x<0?0:St.gammq(x+1,l)}
// ---- Freedman's inequality, two-sided, with peeling over the predictable variance ------------------------------------------
// S = sum (y_n - p_n), |increment| <= 1, W = sum of conditional variances. For each level v_j = 2^j (j = 0..J) the event
// {|S| >= t_j and W <= v_j} has probability <= 2 exp(-t_j^2 / (2 (v_j + t_j/3))); t_j is set so each level gets alpha/(J+1).
const FJ=24;
function freedman(S,W,alpha){const L=Math.log(2*(FJ+1)/alpha);let j=0;while(j<FJ&&W>Math.pow(2,j))j++;const v=Math.pow(2,j),t=L/3+Math.sqrt(L*L/9+2*v*L);
  return {t,ok:Math.abs(S)<t,z:S/Math.sqrt(Math.max(W,1e-12)),v}}
// ---- DM11 group: number of agreeing product pairs per month, exact by quadrature over the common driver ---------------------
// product i is "above" in month t when d >= k_it, i.e. when the latent L = sqrt(rho) s Z + sqrt(1-rho) s e - s^2/2 >= tau_it.
function dm11Month(taus,rho,s,Q){Q=Q||801;const n=taus.length,out=new Float64Array(n*(n-1)/2+1),pairs=m=>m*(m-1)/2+(n-m)*(n-m-1)/2;
  const a=Math.sqrt(rho)*s,b=Math.sqrt(1-rho)*s,zmax=9,h=2*zmax/(Q-1);
  for(let q=0;q<Q;q++){const z=-zmax+q*h,wq=(q===0||q===Q-1?1:q%2?4:2)*h/3*Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
    const pm=new Float64Array(n+1);pm[0]=1;taus.forEach((tau,i)=>{const p=1-Phi((tau+s*s/2-a*z)/b);for(let m=i+1;m>=1;m--)pm[m]=pm[m]*(1-p)+pm[m-1]*p;pm[0]*=1-p});
    pm.forEach((v,m)=>out[pairs(m)]+=wq*v)}
  const t=out.reduce((x,y)=>x+y,0);for(let i=0;i<out.length;i++)out[i]/=t;return dist(0,out)}
module.exports={dist,point,convolve,power,trim,bern,weightedBernoulli,poissonBinomial,mean,region,rounded,roundedNormal,roundedLognormal,cdfNormalRounded,nbCdf,pois,gammaInv,gammaP,freedman,dm11Month,Phi};
