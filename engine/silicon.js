'use strict';
// Two interleaved FCC sublattices, indexed in quarters of a cubic cell.
// A bond owns two distinct valence slots. Vacancies share this same graph.
function diamondLattice({pitch=.54,ix=[-10,10],iy=[-3,4],iz=[-3,3],
    offset=[0,-pitch/2,0],inside=()=>true,orient=null}={}){
  const grid=new Map(),atoms=[],bonds=[];
  for(let i=ix[0];i<=ix[1];i++)for(let j=iy[0];j<=iy[1];j++)for(let k=iz[0];k<=iz[1];k++){
    const bit=i&1;
    if((j&1)!==bit||(k&1)!==bit||((i+j+k)&3)!==3*bit)continue;
    const a={i,j,k,x:pitch*i+offset[0],y:pitch*j+offset[1],z:pitch*k+offset[2],links:[],dopant:null};
    if(orient)orient(a);
    if(inside(a))grid.set([i,j,k].join(','),a);
  }
  for(const a of grid.values())if(!(a.i&1)){
    for(const dx of [-1,1])for(const dy of [-1,1]){
      const b=grid.get([a.i+dx,a.j+dy,a.k+dx*dy].join(','));
      if(!b)continue;
      const slot=f=>({x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y),z:a.z+f*(b.z-a.z)});
      const bond={...slot(.5),a,b,slots:[slot(.397),slot(.603)],missing:-1,nb:[]};
      a.links.push(bond);b.links.push(bond);bonds.push(bond);
    }
  }
  for(const a of grid.values()){
    if(!a.links.length)continue;
    atoms.push(a);
    for(const s of a.links)for(const t of a.links)if(s!==t)s.nb.push({to:t,via:a,side:t.a===a?0:1});
  }
  return {atoms,bonds,grid};
}
