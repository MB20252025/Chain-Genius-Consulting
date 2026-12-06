// Seeded random numbers for the synthetic generator. Deterministic: no Math.random, no clock.
// Independent streams: stream(seed, label) gives a generator whose sequence depends only on the seed and the label, so adding
// or reordering families never changes the numbers drawn by other parts of a scenario.
'use strict';
const {sha256}=require('./sha256');
function mulberry32(a){a>>>=0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
function stream(seed,label){const h=sha256(String(seed)+'|'+label);return tools(mulberry32(parseInt(h.slice(0,8),16)))}
function tools(r){let spare=null;
  const U=(a,b)=>a+(b-a)*r(),I=(a,b)=>Math.floor(U(a,b+1)),pick=arr=>arr[Math.floor(r()*arr.length)];
  const N=()=>{if(spare!==null){const s=spare;spare=null;return s}let u=0;while(u===0)u=r();const v=r(),m=Math.sqrt(-2*Math.log(u));spare=m*Math.sin(2*Math.PI*v);return m*Math.cos(2*Math.PI*v)};
  // gamma(shape k, scale 1): Marsaglia-Tsang; k<1 boosted
  const G=k=>{if(k<1){const u=r()||1e-12;return G(k+1)*Math.pow(u,1/k)}const d=k-1/3,c=1/Math.sqrt(9*d);for(;;){let x,v;do{x=N();v=1+c*x}while(v<=0);v=v*v*v;const u=r();if(u<1-0.0331*x*x*x*x)return d*v;if(Math.log(u||1e-300)<0.5*x*x+d*(1-v+Math.log(v)))return d*v}};
  // Poisson: Knuth for small means, normal approximation (rounded, >=0) above 500
  const P=mu=>{if(!(mu>0))return 0;if(mu>500)return Math.max(0,Math.round(mu+Math.sqrt(mu)*N()));const L=Math.exp(-mu);let k=0,p=1;do{k++;p*=r()}while(p>L);return k-1};
  // negative binomial with mean mu and coefficient of variation cv (gamma-Poisson); falls back to Poisson when cv^2 <= 1/mu
  const NB=(mu,cv)=>{if(!(mu>0))return 0;const ex=cv*cv-1/mu;if(ex<=0)return P(mu);const k=1/ex;return P(G(k)*mu/k)};
  const LN=(mu,cv)=>{const s2=Math.log(1+cv*cv);return mu*Math.exp(Math.sqrt(s2)*N()-s2/2)};
  return {r,U,I,pick,N,G,P,NB,LN}}
module.exports={mulberry32,stream,tools};
