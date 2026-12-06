// Statistics for the GS2-5 large-sample and DM4 drift tests. Exact where it matters (DM4 slope sign, Poisson-binomial failure
// counts), numerically exact for rounded continuous draws, and one shared error budget so that running many checks together does
// not create an unreasonable overall false-failure rate (owner condition 4, 5 Dec 2026).
'use strict';
// ---- error budget ---------------------------------------------------------------------------------------------------------
// Every statistical acceptance check is two-sided at 4 standard errors (alpha = 6.33e-5 for a correct generator) unless it says
// otherwise; the DM4 failure-count rule uses alpha = 0.001. The test files register each check's alpha and assert that the total,
// a Bonferroni upper bound on the chance that a correct generator fails anything, stays at or below BUDGET.
const Z=4,BUDGET=0.01;
// ---- normal distribution --------------------------------------------------------------------------------------------------
// erfc with relative error < 1.2e-7 everywhere (Numerical Recipes, Chebyshev fit)
function erfc(x){const z=Math.abs(x),t=1/(1+0.5*z);
  const r=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(0.37409196+t*(0.09678418+t*(-0.18628806+t*(0.27886807+t*(-1.13520398+t*(1.48851587+t*(-0.82215223+t*0.17087277)))))))));
  return x>=0?r:2-r}
const Phi=x=>0.5*erfc(-x/Math.SQRT2);
const ALPHA=2*(1-Phi(Z));               // 6.33e-5
const twoSidedP=z=>erfc(Math.abs(z)/Math.SQRT2);
// ---- chi-square upper tail (regularised incomplete gamma Q) -----------------------------------------------------------------
function lgamma(x){const c=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(const k of c)s+=k/++y;return -t+Math.log(2.5066282746310005*s/x)}
function gammq(a,x){if(x<=0)return 1;const gl=lgamma(a);
  if(x<a+1){let ap=a,sum=1/a,del=sum;for(let n=0;n<1000;n++){ap++;del*=x/ap;sum+=del;if(Math.abs(del)<Math.abs(sum)*1e-15)break}return 1-sum*Math.exp(-x+a*Math.log(x)-gl)}
  let b=x+1-a,c=1e300,d=1/b,h=d;for(let i=1;i<1000;i++){const an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;c=b+an/c;if(Math.abs(c)<1e-300)c=1e-300;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<1e-15)break}
  return Math.exp(-x+a*Math.log(x)-gl)*h}
const chi2P=(x,k)=>gammq(k/2,x/2);
// ---- exact moments of a rounded continuous draw ----------------------------------------------------------------------------
// value = max(floor, round(X)) for X with CDF F. Sums k * P(round(X)=k) over the support, to a tail mass below 1e-13.
function roundedMoments(F,floor,lo,hi){let m1=0,m2=0;const k0=Math.max(floor,Math.floor(lo)),k1=Math.ceil(hi);
  const pFloor=F(floor+0.5);m1+=floor*pFloor;m2+=floor*floor*pFloor;
  for(let k=Math.max(k0,floor+1);k<=k1;k++){const p=F(k+0.5)-F(k-0.5);m1+=k*p;m2+=k*k*p}
  return {mean:m1,var:m2-m1*m1}}
const normalCdf=(mu,sd)=>x=>Phi((x-mu)/sd);
const lognormalCdf=(mu,cv)=>{const s2=Math.log(1+cv*cv),s=Math.sqrt(s2),m=Math.log(mu)-s2/2;return x=>x<=0?0:Phi((Math.log(x)-m)/s)};
function roundedNormal(mu,sd,floor){return roundedMoments(normalCdf(mu,sd),floor,mu-12*sd,mu+12*sd)}
// lognormal: exact sum up to K, then the continuous partial moments above K + 0.5 (rounding adds 1/12 to the second moment there)
function roundedLognormal(mu,cv,floor){const s=Math.sqrt(Math.log(1+cv*cv)),m=Math.log(mu)-s*s/2,F=lognormalCdf(mu,cv),K=Math.min(Math.ceil(Math.exp(m+14*s)),4000);
  let m1=floor*F(floor+0.5),m2=floor*floor*F(floor+0.5);for(let k=floor+1;k<=K;k++){const p=F(k+0.5)-F(k-0.5);m1+=k*p;m2+=k*k*p}
  const a=Math.log(K+0.5),tail=1-F(K+0.5);m1+=Math.exp(m+s*s/2)*Phi((m+s*s-a)/s);m2+=Math.exp(2*m+2*s*s)*Phi((m+2*s*s-a)/s)+tail/12;
  return {mean:m1,var:m2-m1*m1}}
// ---- exact distribution of the DM4 trend sign ------------------------------------------------------------------------------
// For a 0/1 series y_t ~ Bernoulli(p_t), t = 0..n-1, independent, the least-squares slope has the sign of S = sum (2t-(n-1)) y_t.
// Returns P(S>0), P(S<0), and the exact mean and variance of the slope itself.
function slopeSign(ps){const n=ps.length,w=ps.map((_,t)=>2*t-(n-1)),off=w.reduce((a,b)=>a+Math.abs(b),0);
  let dist=new Float64Array(2*off+1);dist[off]=1;
  for(let t=0;t<n;t++){const nd=new Float64Array(2*off+1),p=ps[t];for(let s=0;s<dist.length;s++){const v=dist[s];if(!v)continue;nd[s]+=v*(1-p);nd[s+w[t]]+=v*p}dist=nd}
  let pos=0,neg=0;for(let s=0;s<dist.length;s++){if(s>off)pos+=dist[s];else if(s<off)neg+=dist[s]}
  const tb=(n-1)/2,sxx=ps.reduce((a,_,t)=>a+(t-tb)**2,0);
  return {pos,neg,mean:ps.reduce((a,p,t)=>a+(t-tb)*p,0)/sxx,var:ps.reduce((a,p,t)=>a+(t-tb)**2*p*(1-p),0)/(sxx*sxx)}}
function slope(ys){const n=ys.length,tb=(n-1)/2;let num=0,den=0;ys.forEach((y,t)=>{num+=(t-tb)*y;den+=(t-tb)**2});return num/den}
// ---- Poisson-binomial: number of failures when item i fails with probability f[i] -------------------------------------------
function poissonBinomial(f){let d=new Float64Array(f.length+1);d[0]=1;f.forEach((q,i)=>{for(let k=i+1;k>=1;k--)d[k]=d[k]*(1-q)+d[k-1]*q;d[0]*=1-q});return d}
// smallest c with P(failures > c) <= alpha
function failureBound(f,alpha){const d=poissonBinomial(f);let tail=1;for(let c=0;c<d.length;c++){tail-=d[c];if(tail<=alpha)return {c,tail}}return {c:f.length,tail:0}}
// ---- sample summaries -------------------------------------------------------------------------------------------------------
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function moments(a){const n=a.length,m=mean(a);let m2=0,m4=0;for(const x of a){const d=x-m;m2+=d*d;m4+=d*d*d*d}m2/=n;m4/=n;return {n,mean:m,var:m2*n/(n-1),m4}}
// ---- a check that has three outcomes: PASS, FAIL (genuine), INSUFFICIENT EVIDENCE --------------------------------------------
// est: the measured value; exp: the value a correct generator gives exactly; se: standard error of est; tol: the smallest error
// the check must be able to detect (precision requirement, 4*se <= tol). A result beyond 4 SE is a genuine failure whatever the
// precision; within 4 SE it is a pass only if the check was precise enough to have seen an error of size tol.
function judge(est,exp,se,tol){const z=(est-exp)/se;if(Math.abs(z)>Z)return {state:'FAIL',z};if(Z*se>tol)return {state:'INSUFFICIENT',z};return {state:'PASS',z}}
module.exports={Z,ALPHA,BUDGET,Phi,erfc,twoSidedP,chi2P,gammq,roundedMoments,roundedNormal,roundedLognormal,normalCdf,lognormalCdf,slopeSign,slope,poissonBinomial,failureBound,mean,moments,judge};
