import * as T from './assets/three.js';

export const rgb = (i) =>
  new T.Vector3(((i >> 16) & 255) / 255, ((i >> 8) & 255) / 255, (i & 255) / 255);
const common = `
uniform float clock, farLimit, width, lengthZ, stage;
uniform vec3 mist, tint, pigment, planks;
uniform sampler2D noiseMap;
varying vec3 P;
float sq(float x){return x*x;}
float beam(float x,float z){return exp(-sq(x)*.25-sq(z)*.14);}
vec3 haze(vec3 c){
  float d=length(cameraPosition-P);
  float f=d/farLimit;
  float foggy=smoothstep(.03,1.18,f);
  float dy=max(0.,P.y);
  float shaft=exp(-abs(P.x+dy*.42)*.34)*exp(-abs(mod(P.z+11.,14.)-7.)*.55);
  float air=(.53+.46*smoothstep(-.5,7.,dy));
  return mix(c,mist*air+tint*.12*shaft, foggy)+mist*min(.32,f*.36);
}
float lamps(vec3 p){
  float x=abs(p.x);
  float u=abs(x-width+.52);
  float v=mod(p.z+6.5,8.)-4.;
  return 1.8/(1.+.69*(u*u+v*v+sq(p.y-2.8)));
}
`;
const solidVert = `
attribute vec4 surface;
varying vec4 prop;
varying vec2 UV;
varying vec3 N,P;
void main(){
  vec4 v=vec4(position,1.);
  vec3 n=normal;
  #ifdef USE_INSTANCING
    v=instanceMatrix*v;
    n=mat3(instanceMatrix)*n;
  #endif
  vec4 world=modelMatrix*v;
  P=world.xyz; N=normalize(mat3(modelMatrix)*n);
  prop=surface;UV=uv;
  gl_Position=projectionMatrix*viewMatrix*world;
}`;
const solidFrag =
  common +
  `
uniform sampler2D atlas,realm,faces;
#ifdef WEDDING
uniform sampler2D wedding;
#endif
varying vec4 prop;
varying vec2 UV;
varying vec3 N;
vec3 textureAt(vec2 uv,float k){
  vec2 sampleUV = vec2(mod(k,2.),1.-floor(k*.5))*.5+.006+fract(uv)*.488;
  return texture2D(atlas,sampleUV).rgb;
}
void main(){
  if(P.y<-.025 && P.z > -lengthZ-5.)discard;
  float k=prop.x;
  vec3 dye=prop.yzw;
  if(k>3.5 && k<4.5){gl_FragColor=vec4(haze(dye*(1.38+.07*sin(14.*clock))),1.);return;}
  vec3 V=normalize(cameraPosition-P), n=normalize(N);
  if(!gl_FrontFacing)n=-n;
  vec2 tc=UV;
  vec3 a=dye;
  #ifdef WEDDING
  if(k < -33.5){
    // Four separately unwrapped panels. Inset the borders to avoid mip bleed.
    float id=floor(-k-33.5);
    vec2 tile=vec2(mod(id,2.),1.-floor(id*.5));
    vec3 silk=texture2D(wedding,tile*.5+.004+clamp(UV,0.,1.)*.492).rgb;
    vec3 key=normalize(vec3(-.64,.86,.17)+.91*V);
    vec3 halfDir=normalize(V+key);
    float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
    float gloss=clamp(dot(n,halfDir),0.,1.);
    float light=.36+.61*max(dot(n,key),0.)+.22*max(0.,dot(n,V));
    vec3 c;
    if(id==2.) {
      // Pale skin below the shadow cast by the veil.
      float shade=1.-.66*smoothstep(.58,1.,UV.y);
      vec3 skin=mix(silk,silk.bgr,.23)*vec3(1.,1.03,1.11);
      c=(skin*light+.094*pow(gloss,39.))*shade;
    } else if(id<4.) {
      float thread=smoothstep(.13,.53,silk.g);
      float shine=pow(gloss,19.);
      c=silk*dye*(light+.24*thread)+vec3(1.,.68,.27)*thread*dye*0.85*(.34*shine+.19*rim);
      c+=dye*(vec3(.16,.026,.022)*shine+tint*.085*rim);
    } else if(id==4.) {
      c=dye*(.73*light+.24*rim+.28*pow(gloss,10.))+vec3(1.,.86,.54)*.55*pow(gloss,50.);
    } else if(id==5.) {
      c=dye*light+tint*(.072*rim+.091*pow(gloss,26.));
    } else if(id==6.) {
      float veins=texture2D(noiseMap,UV*vec2(.7,.3)).r;
      c=dye*(.7*light+.08+.12*veins)*vec3(.99,.96,1.03)+tint*(.105*rim+.08*pow(gloss,45.));
    } else {
      c=dye*light+vec3(.29,.12,.08)*pow(gloss,31.)+tint*.082*rim;
    }
    c*=mix(.51,1.,smoothstep(.0,.56,P.y));
    gl_FragColor=vec4(haze(c),1.);
    return;
  }
  #endif
  // Foliage, stratified rock, engraved metal and woven silk.
  if(k < -29.5) {
    float id=floor(-k-29.5);
    vec2 tile=vec2(mod(id,2.),1.-floor(id*.5));
    vec3 tex=texture2D(faces,tile*.5+.005+clamp(UV,0.,1.)*.49).rgb;
    float fade=smoothstep(-.04,.061,UV.x)*smoothstep(-.04,.059,1.-UV.x)
        * smoothstep(-.12,.06,1.-UV.y)*smoothstep(-.12,.016,UV.y);
    vec3 L=normalize(vec3(-.48,.92,.53)+.52*V);
    float key=.32+.73*max(dot(n,L),0.);
    float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
    vec3 skin=mix(dye*.61,tex,fade);
    float eyes=id<.5?.743:id<1.5?.834:id<2.5?.76:.811;
    vec2 eyeUV=vec2((abs(UV.x-.50)-.245)/.068,(UV.y-eyes)/.049);
    float core=exp(-dot(eyeUV,eyeUV)*.84);
    vec3 fire=id<.5?vec3(.86,.087,.024):id>2.5?vec3(.87,.53,.043):vec3(.54,.57,.56);
    vec3 color=skin*key+fire*core+tint*rim*.113+tint*.054*pow(max(dot(normalize(L+V),n),0.),48.);
    gl_FragColor=vec4(haze(color),1.);return;
  }
  if(k < -20.5) {
    vec3 sun=normalize(vec3(-.35,.82,-.37));
    float facing=clamp(dot(V,n),0.,1.);
    float edge=pow(1.-facing,3.);
    float veins=texture2D(noiseMap,tc*vec2(.57,.12)).r;
    float dust=texture2D(noiseMap,tc*1.96).r;
    float photo=textureAt(tc,k < -22.5 ? 3.:1.).r;
    if(k < -28.5){
      float lit=pow(clamp(dot(n,V),0.,1.),1.3);
      float bands=.72+.28*smoothstep(.0,.21,abs(sin(UV.y*52.)));
      float shape=(.29+.86*lit)*bands*(.81+.24*veins);
      gl_FragColor=vec4(haze((dye*shape+vec3(.41,.084,.018)*lit*lit)*(.97+.03*sin(clock*4.))),1.);
      return;
    }
    if(k> -21.5){
      float rib=cos(tc.x*123.+8.*tc.y)*.045+.18*exp(-abs(tc.x-.5)*90.);
      float leaf=.38+.49*max(dot(n,sun),0.)+.26*max(dot(n,-sun),0.);
      vec3 c=dye*leaf*(.57+veins*.67+dust*.2+rib);
      c+=tint*(.15*edge+.14*pow(max(0.,dot(n,normalize(sun+V))),17.));
      c*=mix(.36,1.,smoothstep(.15,2.,P.y));
      gl_FragColor=vec4(haze(c),1.);return;
    }
    float crag=textureAt(tc*2.5+vec2(veins*.08,0.),1.).g;
    vec3 normal=normalize(n+vec3(dust-.45,veins-.5,photo-.58)*(k< -22.5?.24:.8));
    float f=max(dot(normal,normalize(sun+V)),0.);
    float silver=pow(f,20.)+.33*pow(clamp(dot(normal,V),0.,1.),40.);
    vec3 c=dye*(.31+.49*max(dot(sun,normal),0.)+.26*max(0.,dot(V,normal)))*(.35+photo*.51+crag*.56+veins*.17);
    c+=tint*(.23*silver+.11*edge)*(.66+.38*veins);
    if(k < -23.5) c+=.16*dye*(.44+.56*sin(90.*tc.x+.68*sin(tc.y*33.)))+.028*dust;
    if(k < -24.5){
      vec2 cell=k < -27.5 ? vec2(1.,0.) : k < -26.5 ? vec2(0.,0.) : k < -25.5 ? vec2(1.,1.):vec2(0.,1.);
      vec2 sampleUV=k > -25.5 ? (P.xy+P.z*vec2(.42,.16))*.51 : tc;
      if(k< -26.5 && k > -27.5) sampleUV*=vec2(2.,1.1);
      vec3 tex=texture2D(realm,cell*.5+.007+fract(sampleUV)*.486).rgb;
      float luminance=dot(tex,vec3(.27,.61,.12));
      vec3 da=dFdx(P),db=dFdy(P);
      vec3 gradient=dFdx(luminance)*cross(db,n)+dFdy(luminance)*cross(n,da);
      float denom=dot(da,cross(db,n));
      vec3 detail=normalize(n-sign(denom)*gradient*.009/max(.00001,abs(denom)));
      float lighting=.21+.72*max(0.,dot(sun,detail))+.38*max(dot(V,detail),0.);
      float highlight=pow(max(0.,dot(detail,normalize(V+sun))),21.);
      vec3 base=tex*mix(vec3(.69),dye*1.4,.58);
      if(k < -26.5 && k > -27.5)base=tex*vec3(1.2,.96,.92);
      c=base*lighting+tint*(.19*highlight+.067*edge);
    }
    c*=mix(.42,1.,smoothstep(0.,.74,P.y));
    gl_FragColor=vec4(haze(c),1.);return;
  }
  if(k < -18.5) {
    float slit = smoothstep(.005, .012, abs(UV.x));
    vec3 light = mix(vec3(.12,.018,.012), dye, slit);
    gl_FragColor=vec4(haze(light*(1.1+.18*sin(clock*5.))),1.);return;
  }
  if(k < -17.5) {
    float rim=smoothstep(.12,.31,dot(n,V));
    float shade=.81+.21*dot(n,normalize(vec3(-.4,.85,.52)));
    gl_FragColor=vec4(haze(mix(vec3(.035,.021,.064),dye*shade,rim)),1.);return;
  }
  if(k< -12.5) {
    vec3 L=normalize(vec3(-.46,.85,.13)+V*.78);
    float key=clamp(dot(n,L)*.54+.51,0.,1.);
    float fres=pow(1.-clamp(dot(n,V),0.,1.),3.);
    float spec=clamp(dot(n,normalize(V+L)),0.,1.);
    vec3 c=dye*mix(vec3(.60,.44,.39),vec3(1.04,1.02,1.),key);
    if (k> -14.5) {
      c+=vec3(.09,.051,.04)*pow(spec,14.)+tint*.12*fres;
      if(k< -13.5){
        vec2 p=vec2(abs(UV.x),UV.y);
        float blush=exp(-sq((p.x-.175)/.094)-sq((p.y+.149)/.053));
        float warm=exp(-sq((p.x-.15)/.102)-sq((p.y+.059)/.085));
        float nose=exp(-sq(p.x/.036)-sq((p.y+.184)/.009));
        c=mix(c,vec3(1.,.36,.40),.26*blush+.17*warm);
        c*=1.-.074*nose;
        c-=vec3(.14,.14,.12)*exp(-sq((p.x-.018)/.008)-sq((p.y+.182)/.004));
        c+=vec3(.062)*exp(-sq(p.x/.024)-sq((p.y+.162)/.015));
        c*=.84+.16*smoothstep(-.409,-.32,p.y);
      }
    } else if(k> -15.5){
      float lines=UV.x*530.+sin(UV.y*10.+UV.x*10.)*.46;
      float comb=sin(lines)*.025+sin(lines*.37)*.026+sin(lines*.184)*.033;
      float rim=pow(max(dot(n,normalize(vec3(-.83,.44,-.48))),0.),4.);
      c=dye*(.43+key*.73+comb)+vec3(.20,.12,.077)*pow(spec,12.);
      c+=vec3(.36,.49,.62)*(.26*fres+.54*rim)*(.95+comb);
    } else if(k> -16.5){
      float knit=abs(fract(UV.x*7.)-.5);
      float rib=cos(6.28318*(UV.y*5.+knit*.71));
      c=dye*(.52+.58*key+.062*rib+.055*sin(UV.x*87.9646));
      c+=vec3(.185,.049,.03)*pow(spec,17.)+tint*.072*fres;
    } else {
      vec2 p=UV;
      float r=length(vec2(p.x,p.y*.94));
      float glint=exp(-sq(length(p-vec2(-.022,.011))/.008))+.54*exp(-sq(length(p-vec2(.016,-.033))/.0045));
      float fire=exp(-sq((r-.042)/.011))*smoothstep(.005,.046,-p.y);
      vec3 iris=vec3(.061,.043,.037)+vec3(.15,.073,.052)*(1.-smoothstep(-.04,.02,p.y))+vec3(.36,.195,.126)*fire;
      iris*=.58+.42*smoothstep(.025,.039,r);
      iris+=vec3(.089,.077,.069)*smoothstep(.013,.028,p.y);
      iris*=1.-.59*smoothstep(.046,.054,r);
      c=mix(iris,vec3(.99,.91,.87)*(.83+.17*key),smoothstep(.0525,.055,r));
      c+=vec3(1.4)*glint;
    }
    if(stage>8.)c*=.77;
    gl_FragColor=vec4(haze(c),1.);return;
  }
  // Satin finish for the little figures. Separate pigments for ink and eye lights.
  if(k< -9.5){
    vec3 L=normalize(vec3(-.57,.83,.46)+.36*V);
    float ndv=clamp(dot(n,V),0.,1.);
    float edge=pow(1.-ndv,2.);
    float key=clamp(dot(n,L)*.54+.53,.0,1.);
    float bounce=max(-n.y,0.);
    vec3 c=dye*mix(vec3(.52,.38,.36),vec3(1.02,1.01,1.0),key);
    c+=vec3(.065,.053,.031)*bounce;
    c+=tint*.14*edge+vec3(.086,.081,.064)*pow(max(0.,dot(n,normalize(L+V))),15.);
    c+=vec3(.13,.14,.16)*pow(max(0.,dot(n,normalize(vec3(.55,.74,-.7)))),5.);
    c*=1.-.43*pow(1.-ndv,4.);
    if(k< -10.5)c=dye*(.81+.22*key)+.065*edge;
    if(k< -11.5)c=dye;
    c*=mix(.68,1.,smoothstep(-.05,.33,P.y));
    if(stage>8.)c*=.77;
    gl_FragColor=vec4(haze(c),1.);return;
  }
  // Skin, iris, pupil and mouth use wet, smooth materials in the same forward pass.
  if((k>4.5&&k<5.5)||k< -1.5){
    vec3 L=normalize(vec3(-.48,.76,.35));
    float f=pow(1.-clamp(dot(n,V),0.,1.),2.4);
    float gloss=pow(max(0.,dot(n,normalize(V+L))),74.);
    float rim=max(dot(n,normalize(vec3(-.4,.74,-.52))),.0);
    vec2 wetUV=P.xy*vec2(4.2,3.8)+P.z*1.9;
    vec3 drops=texture2D(noiseMap,wetUV).rgb;
    float sparkle=smoothstep(.75,.96,drops.r)*smoothstep(.51,.78,drops.g);
    float top=.345+.345*clamp(n.y+.36,0.,1.)+.145*max(dot(n,normalize(vec3(-1.,.55,-.3))),0.);
    float low=1.-smoothstep(.12,1.36,P.y);
    vec3 skin=dye;
    if(k>4.5){
      float oval=length(vec2(UV.x/1.34,(UV.y+.42)/1.47));
      skin=mix(vec3(.2588,.3608,.4235),dye,smoothstep(.98,1.01,oval));
      float eye=length(vec2(abs(UV.x)-.578,UV.y-2.569));
      skin*=.62+.38*smoothstep(.215,.367,eye);
      skin*=.87+.13*smoothstep(.02,.22,abs(UV.y-1.81));
    }
    vec3 c=skin*(.22+1.28*top+.09*max(dot(n,L),0.)-.12*low);
    // Preserve the blue-black hue when the pool lighting changes.
    vec3 wetLight=mix(tint,vec3(.55,.89,.98),.54);
    c+=wetLight*(.28*f+.21*gloss+.44*pow(rim,4.)+.76*sparkle*(.2+f+rim));
    c+=wetLight*.13*pow(max(0.,dot(n,normalize(vec3(.46,.95,-.41)))),8.);
    c*=.78+.22*smoothstep(-.2,.6,P.y);
    c+=wetLight*low*.041;
    if(k< -2.5)c=dye*(.46+.38*max(n.y+.35,0.))+tint*(.061*f+.19*gloss);
    if(k< -4.5)c=dye;
    if(k< -6.5)c=dye*(.37+.25*UV.y)+vec3(.14,.019,.009)*smoothstep(.72,.95,UV.y)*(1.-abs(UV.x*2.-1.));
    if(stage>8.)c*=.66;
    gl_FragColor=vec4(haze(c),1.);return;
  }
  bool wood=(k>-.5 && k<.5)||k>5.5;
  float surfaceType=k;

  if(wood)surfaceType=0.;
  if(k>-.5) a*=textureAt(tc,surfaceType);
  float luma=dot(a,vec3(.25,.55,.20));
  vec3 q0=dFdx(P);vec3 q1=dFdy(P);
  vec3 bump=dFdx(luma)*cross(q1,n)+dFdy(luma)*cross(n,q0);
  float det=dot(q0,cross(q1,n));
  float relief=wood?.014:.026;
  n=normalize(n-sign(det)*bump*relief/max(abs(det),.000018));
  float d=length(P-cameraPosition);
  float l=length(vec2(P.x,P.z+lengthZ));
  float load=exp(-max(0.,d-1.5)*.27);
  float height=clamp((P.y+.6)*.52,.0,1.);
  float ciel=mod(P.z+11.,14.)-7.;
  float lg=beam(P.x+(P.y-2.)*.42,ciel);
  float lg2=beam((abs(P.x)-9.)*.7,abs(ciel)-6.);
  float sideLamp=lamps(P);
  vec3 warm=vec3(1.,.465,.185);
  float sun=(.18+.78*lg+.32*lg2);
  float onTop=clamp(n.y,.0,1.);
  vec3 shine=vec3(.03);
  vec3 L=normalize(vec3(2.,7.4-P.y,-ciel));
  vec3 H=normalize(V+L);
  float glint=pow(max(0.,dot(n,H)),34.);
  vec3 highlight=tint*glint*sun*.63;
  float spec=pow(max(0.,dot(reflect(-V,n),normalize(vec3(.5,.72,-.9)))),25.);
  float wet=texture2D(noiseMap,P.xz*.144+P.y*.08).r;
  vec3 cold=tint*.78+vec3(.22);
  shine+=tint*(sun*(.32+.57*max(0.,dot(n,L)))+.045);
  shine+=cold*load*(.45+.75*max(dot(n,V),0.));
  shine+=warm*(sideLamp*2.25+1.66/(1.+l*l*.13));
  if(wood){
    a*=planks*1.34;
    float soak=smoothstep(.35,.7,wet);
    a*=.79+.21*soak;
    float grazing=pow(clamp(1.-dot(n,V),0.,1.),3.);
    float slatLight=pow(max(0.,dot(reflect(-V,n),normalize(vec3(.1,.45,-1.)))),24.);
    highlight+=tint*slatLight*(.09+grazing*.38)*soak;
    if(stage==6.||stage==7.||stage==10.)a=mix(a,a*vec3(.44,.7,.26),smoothstep(.59,.78,wet)*.8);
    shine+=vec3(.33,.30,.27)+tint*.20;
    if(k>5.5){
      float scar=abs(tc.x-.5+sin(tc.y*29.)*.037+.062*sin(tc.y*15.)+sin(tc.y*81.)*.02);
      if(scar<.026) a=mix(vec3(.97,.255,.08),vec3(.08,.025,.022),1.-smoothstep(.003,.012,scar));
      if(scar<.1)shine.r+=.4;
    }
  }
  float ao=(.7+.3*height)*(.95-.18*smoothstep(width-1.6,width,abs(P.x)));
  float caustic=pow(max(0.,1.-abs(texture2D(noiseMap,P.xz*.07+P.y*.12+clock*.008).r-.5)*4.),5.);
  vec3 color=a*shine*ao+highlight*(.32+wet)+spec*tint*(.07+.2*wet)+tint*caustic*.075*(1.-height);
  if(stage>8.)color*=.39+.73*load;
  if(k>5.5 && n.y>.55)color+=vec3(.075,.008,.002);
  if(P.y<.34)color*=.96;
  color*=.98+.035*sin(11.4*clock+P.z*.34)*lg;
  gl_FragColor=vec4(haze(color),1.);
}`;

const waterVert = `
varying vec3 P;varying vec4 clip;
uniform float clock;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  P.y+=.016*sin(P.x*2.3+P.z*3.1+clock*1.5)+.022*cos(P.z*2.-clock*.95);
  clip=projectionMatrix*viewMatrix*vec4(P,1.);
  gl_Position=clip;
}`;
const waterFrag =
  common +
  `
varying vec4 clip;
uniform vec3 beast;
uniform vec2 swimmer;
uniform sampler2D reflection;
uniform float ripple, simple;
vec2 field(vec2 p){
  vec2 f=vec2(clock*.014,clock*.027);
  vec2 a=texture2D(noiseMap,p*.043+f).gb;
  vec2 b=texture2D(noiseMap,p.yx*.095-f.yx).bg;
  vec2 c=texture2D(noiseMap,p*.27-f*.73).gb;
  return (a-.5)*1.36+(b-.5)*.85+(c-.5)*.52;
}
void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  vec3 V=normalize(cameraPosition-P);
  vec2 p=P.xz;
  vec2 slope=field(p*vec2(.83,1.24));
  float d=distance(P,cameraPosition);
  float wake=length(p-beast.xy);
  float local=distance(p,swimmer);
  float ring=sin(wake*10.-clock*6.)*exp(-abs(wake-1.7)*.6)*(.25+beast.z*.75);
  slope+=normalize(p-beast.xy+.0001)*ring*.22;
  slope+=normalize(p-swimmer+.0001)*sin(local*12.-clock*7.)*exp(-local*.91)*(.19+ripple*.48);
  vec3 n=normalize(vec3(slope.x*.46,1.,slope.y*.41));
  float f=pow(max(.0,1.-abs(dot(V,n))),3.);
  vec3 ray=reflect(-V,n);
  vec2 offset=vec2(slope.x*.026,slope.y*.066)*(1.3+2.*f);
  vec2 uv2=clamp(vec2(uv.x,1.-uv.y)+offset,.003,.997);
  vec3 refl=texture2D(reflection,uv2).rgb;
  if(simple>.5)refl=tint*(.11+max(0.,ray.y)*.22);
  float moss=texture2D(noiseMap,p*.042+clock*.004).r;
  float v=abs(mod(P.z+11.,14.)-7.);
  float strip=exp(-abs(sin(1.17*P.x+slope.x*1.6))*.43);
  float luminous=beam(P.x-.8,v)+.29*beam((abs(P.x)-9.)*.5,v-6.);
  vec3 body=pigment*(.35+.39*moss+strip*luminous*.72);
  body+=tint*exp(-abs(P.x-cameraPosition.x)*.5)*.042;
  vec2 trace=p-beast.xy+offset*3.;
  #ifdef WEDDING
  float wakeRadius=length(trace);
  body*=1.-.71*beast.z*(1.-smoothstep(.63,1.64,wakeRadius));
  float sheen=exp(-.62*wakeRadius)*beast.z;
  float crest=exp(-sq(wakeRadius-1.19)*6.)*max(0.,ring+.21);
  body+=vec3(.52,.067,.017)*sheen*(.61+max(0.,slope.y)*1.6);
  body+=vec3(.42,.56,.53)*beast.z*crest;
  #else
  float depth=length(trace*vec2(.88,.69));
  depth=min(depth,1.28*length((trace-vec2(0.,-1.67))*vec2(1.28,.89)));
  depth=min(depth,1.62*length(vec2(abs(trace.x)-1.81,trace.y)*vec2(1.36,.77)));
  float shadow=1.-smoothstep(1.2,2.35,depth);
  body*=1.-shadow*.86;
  #endif
  // Narrow receding highlights below the far door and overhead grilles.
  float door=exp(-abs(ray.x+P.x/max(1.,lengthZ+5.9+P.y+P.z))*31.);
  float rake=pow(max(0.,dot(ray,normalize(vec3(.1,.32,-.95)))),128.);
  body+=door*vec3(.96,.46,.135)*(.28+.5*moss)+rake*.23*tint;
  float gloss=pow(max(0.,dot(ray,normalize(vec3(.2,.63,-.52)))),95.);
  float sparkle=pow(max(0.,dot(ray,normalize(vec3(-.24,.43,-.82)))),250.);
  vec3 color=mix(body,refl,.32+f*.54)+tint*(.98*gloss+.8*sparkle)*(.26+moss);
  color+=vec3(1.,.47,.15)*lamps(P)*(.42+.5*slope.y);
  color+=tint*.13*max(ring,0.);
  color+=tint*.21*ripple*exp(-sq(local-1.3)*7.)*max(slope.y,0.);
  if(stage==0.) {
    color*=.87;
    color+=.035*tint*max(0.,ray.y);
  }
  if(stage>8.)color*=.76;
  gl_FragColor=vec4(haze(color),1.);
}`;

// Tileable multi-frequency noise and its derivatives, stored as a small GPU lookup table.
export function waterNormals() {
  const s = 256,
    field = new Float32Array(s * s),
    data = new Uint8Array(s * s * 4);
  const lerp = (a, b, k) => a + (b - a) * k;
  for (const n of [8, 16, 32, 64, 128]) {
    const grid = Float32Array.from({ length: n * n }, () => Math.random() - 0.5);
    const get = (x, y) => grid[(x % n) + n * (y % n)];
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const xx = (x * n) / s,
          yy = (y * n) / s,
          i = xx | 0,
          j = yy | 0;
        const u = (xx - i) ** 2 * (3 - 2 * (xx - i)),
          v = (yy - j) ** 2 * (3 - 2 * (yy - j));
        field[y * s + x] +=
          lerp(lerp(get(i, j), get(i + 1, j), u), lerp(get(i, j + 1), get(i + 1, j + 1), u), v) *
          (8 / n) ** 0.78;
      }
  }
  const at = (x, y) => field[((y + s) % s) * s + ((x + s) % s)],
    u8 = (x) => Math.max(0, Math.min(255, 128 + x));
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      data[i] = u8(at(x, y) * 184);
      data[i + 1] = u8((at(x + 1, y) - at(x - 1, y)) * 510);
      data[i + 2] = u8((at(x, y + 1) - at(x, y - 1)) * 510);
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, s, s);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
export function surfaces(
  l,
  atlas,
  noise,
  reflection,
  realm = atlas,
  faces = atlas,
  wedding = null,
) {
  const values = {
    atlas,
    realm,
    faces,
    wedding,
    noiseMap: noise,
    clock: 0,
    width: l.half,
    lengthZ: l.end,
    stage: l.original || 0,
    tint: rgb(l.light),
    mist: rgb(l.fog),
    pigment: rgb(l.water),
    planks: rgb(l.wood),
    farLimit: l.range,
    beast: new T.Vector3(),
    swimmer: new T.Vector2(),
    reflection,
    ripple: 0,
    simple: 0,
  };
  const uniforms = Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }]));
  const solid = new T.ShaderMaterial({
    uniforms,
    defines: wedding ? { WEDDING: 1 } : {},
    vertexShader: solidVert,
    fragmentShader: solidFrag,
    side: T.DoubleSide,
  });
  const water = new T.ShaderMaterial({
    uniforms,
    defines: solid.defines,
    vertexShader: waterVert,
    fragmentShader: waterFrag,
  });
  return { uniforms, solid, water };
}
