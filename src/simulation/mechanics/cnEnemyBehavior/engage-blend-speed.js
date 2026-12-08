const f=Math.fround,clamp=x=>Math.max(0,Math.min(1,x));
const sub=(a,b)=>({x:f(a.x-b.x),y:f(a.y-b.y)});
const length=a=>f(Math.sqrt(f(f(a.x*a.x)+f(a.y*a.y))));
const distance=(a,b)=>length(sub(a,b));
const signedAngle=(a,b)=>{
  const denominator=f(length(a)*length(b));if(denominator<1e-15)return 0;
  const cosine=f(f(f(a.x*b.x)+f(a.y*b.y))/denominator);
  const angle=f(Math.acos(Math.max(-1,Math.min(1,cosine)))*f(180/Math.PI));
  return f(angle*(f(f(a.x*b.y)-f(a.y*b.x))<0?-1:1));
};

// Current RuntimeBlendTree SimpleDirectional2D/BarycentricWeights and
// RuntimeClipMotion averageSpeed*weight. Numeric reference, no pose engine.
export function sampleCnEnemyEngageSpeed(blend,position){
  if(blend?.blendType!==1||blend.children.length!==5||blend.children.some(c=>!Number.isFinite(c.averageSpeed)))
    throw new Error('接战平均速度需要当前SimpleDirectional2D五叶来源');
  const children=blend.children,weights=children.map(()=>0),center=children.findIndex(c=>c.position.x===0&&c.position.y===0);
  if(center<0)throw new Error('接战混合缺少源静止叶');
  let best=180,left=0,right=0,sector=false,idle=0;
  for(let j=0;j<children.length;j++){
    if(j===center)continue;const b=children[j].position,angle=signedAngle(b,position);
    if(angle===0){const amount=f(clamp(f(length(position)/length(b))));idle=f(1-amount);weights[j]=amount;sector=false;break;}
    for(let k=0;k<children.length;k++){
      if(j===k)continue;const between=signedAngle(b,children[k].position);
      if(Math.abs(angle)<Math.abs(between)&&f(angle*between)>0&&Math.abs(between)<best){
        sector=true;best=Math.abs(between);left=j;right=k;
      }
    }
  }
  if(sector){
    const b=children[left].position,c=children[right].position,bc=sub(c,b),bp=sub(position,b),m=length(bc);
    const projection=Math.max(0,Math.min(m,f(f(f(bc.x*bp.x)+f(bc.y*bp.y))/m)));
    const q={x:f(f(f(bc.x/m)*projection)+b.x),y:f(f(f(bc.y/m)*projection)+b.y)};
    const amount=f(clamp(f(length(position)/length(q)))),rightWeight=f(f(amount*distance(b,q))/distance(b,c));
    idle=f(1-amount);weights[left]=f(amount-rightWeight);weights[right]=rightWeight;
  }
  weights[center]=idle;
  const speed=children.reduce((sum,c,i)=>f(sum+f(c.averageSpeed*weights[i])),0);
  return {speed,weights,position:{...position},hostPhaseObserved:false,policy:'source-simple-directional-average-speed-reference'};
}
