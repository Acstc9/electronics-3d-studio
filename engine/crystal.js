'use strict';
// The region shader supplies local N-type fraction and depletion, both 0..1.
function crystalGlass({T,add},{extent:[X,Y,Z],origin=[0,0,0],cut=.106,uniforms={},
    declarations='',region,finish=''}){
  // A single closed solid with six windows, twelve bevels and eight
  // three-sided corner facets. Flat normals keep the optical edges crisp.
  function cutBlock(){
    const H=[X,Y,Z],points=[];
    function polygon(...corners){
      const [a,b,c]=corners.map(p=>new T.Vector3(...p));
      const ab=b.clone().sub(a),ac=c.clone().sub(a);
      if(ab.cross(ac).dot(a)<0)corners.reverse();
      for(let i=1;i<corners.length-1;i++)points.push(...corners[0],...corners[i],...corners[i+1]);
    }
    const signs=[-1,1];
    for(let i=0;i<3;i++){
      const j=(i+1)%3,k=(i+2)%3;
      const v=(a,b,c)=>{const p=[];p[i]=a;p[j]=b;p[k]=c;return p;};
      const u=H[i],w=H[j],h=H[k]-cut;
      for(const s of signs){
        polygon(v(s*u,cut-w,-h),v(s*u,w-cut,-h),v(s*u,w-cut,h),v(s*u,cut-w,h));
        for(const t of signs)polygon(
          v(s*u,t*(w-cut),-h),v(s*(u-cut),t*w,-h),
          v(s*(u-cut),t*w,h),v(s*u,t*(w-cut),h));
      }
    }
    for(const i of signs)for(const j of signs)for(const k of signs)polygon(
      [i*X,j*(Y-cut),k*(Z-cut)],[i*(X-cut),j*Y,k*(Z-cut)],[i*(X-cut),j*(Y-cut),k*Z]);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.computeVertexNormals();return g;
  }
  const crystal=cutBlock(),activeBody={value:0};
  function skin(back){
    // A thin reflected field leaves the positions of the carriers intact.
    const mat=new T.ShaderMaterial({
      transparent:true,side:back?T.BackSide:T.FrontSide,depthWrite:false,toneMapped:false,
      extensions:{derivatives:true},
      uniforms:{extent:{value:new T.Vector3(X,Y,Z)},band:{value:1},doping:{value:1},...uniforms,
        origin:{value:new T.Vector3(...origin)},bevelSize:{value:cut},focus:activeBody,rear:{value:back?1:0}},
      vertexShader:`
        varying vec3 p,n;
        void main(){
          p=position;
          n=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          // Route the display skin behind the depth-tested carrier symbols.
          gl_Position.z=.99996*gl_Position.w;
        }`,
      fragmentShader:`
        varying vec3 p,n;
        uniform vec3 extent;
        uniform float bevelSize,band,rear,focus,doping;
        uniform vec3 origin;
        ${declarations}
        float stripe(float d,float w){return exp(-pow(abs(d)/w,2.));}
        float span(float d,float halfWidth,float blur){
          return 1.-smoothstep(halfWidth-blur,halfWidth+blur,abs(d));
        }
        void main(){
          vec3 view=isOrthographic?vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z):normalize(cameraPosition-origin-p);
          vec3 N=normalize(n),k=abs(N);
          vec3 r=reflect(-view,N);
          float incidence=abs(dot(view,N));
          float fresnel=pow(clamp(1.-incidence,0.,1.),3.);
          vec3 d=extent-abs(p);
          ${region}
          float vertical=.5+.5*p.y/extent.y;
          float level=.5+.5*p.z/extent.z;
          vec3 dye=mix(mix(vec3(1.,.15,.24),vec3(1.,.53,.39),vertical),
                       mix(vec3(.025,.27,1.),vec3(.015,.70,1.),vertical),side);
          dye=mix(dye,mix(vec3(.38,.25,.81),vec3(.69,.57,1.),vertical),depletion);
          vec3 clear=mix(vec3(1.,.888,.773),vec3(.63,.994,1.),side);
          clear=mix(clear,vec3(.94,.87,1.),depletion);
          dye=mix(mix(vec3(.30,.41,.70),vec3(.65,.77,.93),vertical),dye,doping);
          clear=mix(vec3(.86,.94,1.),clear,doping);
          // Studio strips seen in the facets. World-space reflection changes
          // with the eye instead of stamping a highlight on the screen.
          float a=r.x+.51*r.y+.048*p.x+.012*p.z;
          float b=.73*r.z-.39*r.y+.058*p.x-.025*p.z;
          float studio=.86*span(a+.36,.038,.014)+.54*span(a+.267,.009,.006)
                      +.56*span(b-.65,.06,.045)+.85*span(b+.32,.016,.009);
          float boxLight=clamp(studio+.26*span(a-.35,.18,.16),0.,1.);
          float major=max(max(k.x,k.y),k.z);
          float facet=1.-step(.94,major);
          float smallCut=1.-step(.65,major);
          // Distances to the nearest pair of edges of a polished window.
          vec3 margin=d+step(vec3(.92),k)*20.;
          float inset=max(0.,min(min(margin.x,margin.y),margin.z)-bevelSize);
          float lip=exp(-inset*10.);
          float hair=1.-smoothstep(.003,.010+fwidth(inset),inset);
          float sheen=stripe(inset-.046,.025)*(.5+.5*boxLight);
          vec3 color=dye;
          float opacity;
          if(facet>.5){
            // Single bright chamfer and one saturated edge instead of
            // a double outline. Light falls across each face independently.
            float t=clamp((k.y>.5?d.y:d.x)/bevelSize,0.,1.);
            float aaw=clamp(fwidth(t)*.6,.012,.24);
            float crest=1.-smoothstep(.04,.10+aaw,t);
            float foot=smoothstep(.71-aaw,.97,t);
            float bounce=.5+.5*sin(p.x*1.16+p.y*1.36+p.z*1.37+2.85*r.x-2.48*r.y);
            float flash=stripe(a+.21,.055)+stripe(b-.71,.054)+stripe(a-.375,.034);
            float fire=clamp(.08+.58*bounce+.44*boxLight+.22*(1.-t)+.16*smallCut,0.,1.);
            vec3 jewel=mix(.94*dye,clear,fire);
            jewel=mix(jewel,.63*dye,.50*foot);
            float polish=.92*crest+.23*fresnel+.9*flash+.21*smallCut;
            color=mix(jewel,vec3(1.),.80*clamp(polish,0.,1.));
            opacity=.60+.11*bounce+.18*crest+.14*foot-.13*rear+.16*flash;
          }else{
            float caustic=exp(-inset*3.)*(.38+.62*stripe(.13*p.x+.18*p.y-.22*p.z+.43*r.x,.32));
            float glow=clamp(.11*vertical+.10*level+.16*caustic+.055*focus,0.,.65);
            color=mix(dye,clear,glow);
            float body=.066+.092*k.y+.19*k.x+.16*fresnel+.12*lip+.038*depletion;
            body+=rear*(.196+.125*k.y+.1*k.x+.17*caustic);
            // Broad, oblique softboxes and narrow reflected strips catch
            // the top and side faces, leaving the main viewing face clear.
            float tilt=dot(r,vec3(.9,-.24,.12))+.081*p.x-.060*p.z;
            float lines=.65*span(tilt+.69,.055,.03)+.35*span(tilt+.59,.009,.006)
              +.45*span(tilt+.075,.10,.055)+.22*span(tilt+.213,.020,.012);
            float reflected=.12*boxLight+.13*sheen+.53*hair+.1*k.y*studio;
            reflected+=(k.y+.62*k.x)*(.58*lines+.11*stripe(tilt+.40,.295));
            reflected+=.095*exp(-inset*3.8);
            float glint=.80*clamp(reflected,0.,.86)*(1.-.64*rear);
            color=mix(color,vec3(1.),glint/(body+glint));
            opacity=body+glint*(1.-body);
          }
          ${finish}
          gl_FragColor=vec4(color,clamp(opacity,0.,.98));
        }`
    });
    const mesh=add('body',new T.Mesh(crystal,mat),...origin);
    mesh.renderOrder=back?0:1;mesh.userData.passThrough=true;
  }
  skin(true);skin(false);

  return activeBody;
}
