'use strict';
// Only load WebGL for chase views. The simulation stays in metres in the XZ plane.
const World=(()=>{
  const view=document.getElementById('view'),canvas=document.getElementById('world');
  const quality=document.getElementById('quality'),{sin,cos,PI}=Math;
  let T,renderer,scene,camera,current,loading=false,failed=false,cache=[],last=0,slow=0,scale=1;
  const themes=[
    ['#080b29','#686292','#17172e','#25293c','#16fbe8','#ff348e'],
    ['#329ee8','#c2e5f4','#189ab7','#515563','#fff5ce','#ff622c'],
    ['#567888','#8a9fa9','#435545','#414752','#ffc26d','#efebdb'],
    ['#4586c0','#ffc396','#484854','#383a48','#ffb644','#fff5cf'],
    ['#040e26','#315276','#91aecf','#27354c','#6dffde','#a1bdff'],
    ['#090827','#975383','#140c28','#252238','#ff31ba','#65deff'],
    ['#227bd5','#e7f5ff','#659b60','#38394a','#e72639','#f4f8ff']
  ];
  const stage=document.getElementById('stage'),mini=document.getElementById('mini').getContext('2d');
  function hide(){stage.hidden=true;view.hidden=false}
  function radar(t,c,others){
    mini.clearRect(0,0,300,220);mini.save();mini.scale(.58/t.scale,.56/t.scale);
    mini.beginPath();
    for(const p of t.path)mini.lineTo(p.x,p.y);
    mini.closePath();mini.lineWidth=10*t.scale;mini.strokeStyle='#ccdeff';mini.stroke();
    for(const o of [...others,c]){
      mini.fillStyle=o===c?'#30ffde':o.color;
      mini.beginPath();mini.arc(o.x,o.y,15*t.scale,0,7);mini.fill();
    }
    mini.restore();
  }
  function init(){
    T=window.THREE;
    renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    camera=new T.PerspectiveCamera(60,5/3,.12,520);
    canvas.addEventListener('webglcontextlost',()=>{failed=true;hide();draw()});
  }
  function mesh(parent,geometry,material,x=0,y=0,z=0){
    const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;
  }
  const lit=(color,shine=20)=>new T.MeshPhongMaterial({color,shininess:shine,specular:0x666877});
  const bright=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide});
  function texture(size,paint,height=size){
    const el=document.createElement('canvas');el.width=size;el.height=height;
    paint(el.getContext('2d'),size);
    const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;return map;
  }
  // Atlases are shared by related circuits. A late load must not revive a previous scene.
  function atlas(name,object){
    const owner=scene;
    object.visible=false;
    const map=new T.TextureLoader().load('../assets/circuit/'+name+'.webp',()=>{
      if(scene!==owner)return;
      object.visible=true;draw();
    });
    map.colorSpace=T.SRGBColorSpace;
    object.material.map=map;
    return map;
  }
  function panorama(theme){
    const city=[0,3,5].includes(theme),row=[0,1,0,1,2,2,1][theme];
    const sky=mesh(scene,new T.SphereGeometry(440,96,24,0,2*PI,PI*.30,PI*(city?.216:theme===1?.225:.25)),
      new T.MeshBasicMaterial({side:T.BackSide,fog:false}));
    const map=atlas(city?'skyline':'horizons',sky);
    // Mirror the two 180° views at their edges and inset UVs to exclude adjacent strips.
    map.wrapS=T.MirroredRepeatWrapping;
    map.repeat.set(2,.32);map.offset.set(.45,(2-row)/3+.007);
    scene.userData.sky=sky;
  }
  function reflection(studio,day,top,horizon,ground,left,right){
    const map=texture(1024,(g,w)=>{
      const sky=g.createLinearGradient(0,0,0,512);
      sky.addColorStop(0,studio?'#526581':top);
      sky.addColorStop(.46,studio?'#121829':horizon);
      sky.addColorStop(.51,'#101628');sky.addColorStop(1,studio?'#273446':ground);
      g.fillStyle=sky;g.fillRect(0,0,w,512);
      for(let x=0;x<w;x+=128){
        g.fillStyle=studio?'#f3fbff':day?'#fff9e9':'#b7dcff';
        g.fillRect(x+5,88,112,studio?31:9);
        g.fillRect(x+5,126,112,4);
        g.fillStyle=x%256?left:right;
        g.fillRect(x+8,166,7,84);g.fillRect(x+20,222,94,6);
      }
    },512);
    map.mapping=T.EquirectangularReflectionMapping;
    return map;
  }
  function showroom(){
    const key=new T.DirectionalLight(0xfff2df,2.1);key.position.set(5,6,5);scene.add(key);
    const wall=texture(2048,(g,w)=>{
      const grad=g.createLinearGradient(0,0,0,512);
      for(const [y,color] of [[0,'#0a101d'],[.37,'#26374c'],[.82,'#0d1627'],[1,'#273f53']])grad.addColorStop(y,color);
      g.fillStyle=grad;g.fillRect(0,0,w,512);
      for(let x=0;x<w;x+=16){
        g.fillStyle='#060c17a0';g.fillRect(x,0,4,465);
        if(x%256)continue;
        g.shadowBlur=32;g.fillStyle=g.shadowColor=x%512?'#91fcff':'#dddfff';
        g.fillRect(x+33,68,6,355);g.fillRect(x+45,68,2,355);g.shadowBlur=0;
      }
      g.fillStyle='#8ffaff';g.fillRect(0,465,w,3);
    },512);
    mesh(scene,new T.CylinderGeometry(8,8,6.4,128,1,true),new T.MeshBasicMaterial({map:wall,side:T.BackSide}),0,3.18);
    const floor=texture(1024,(g,w)=>{
      const light=g.createRadialGradient(512,512,50,512,512,512);
      light.addColorStop(0,'#506076');light.addColorStop(.45,'#283748');light.addColorStop(.5,'#101a25');light.addColorStop(1,'#192a38');
      g.fillStyle=light;g.fillRect(0,0,w,w);
      g.translate(512,512);
      for(let i=0;i<120;i++){
        g.rotate(PI/60);g.fillStyle=i%5?'#546774':'#afcbd4';
        g.fillRect(-.9,189,1.8,i%5?4:10);
        if(i%10===0){g.fillStyle='#080f1a';g.fillRect(0,211,1,301)}
      }
    });
    mesh(scene,new T.PlaneGeometry(16,16),new T.MeshPhongMaterial({map:floor,shininess:26,specular:0x292f38})).rotation.x=-PI/2;
    for(const rad of [2.86,3.21,7.88])mesh(scene,new T.RingGeometry(rad,rad+.022,160),bright(rad===3.21?'#91aebe':'#60f4ee'),0,.008).rotation.x=-PI/2;
  }
  function gantry(t,left,right,box,light){
    const p=t.at(5),span=t.w+.65;
    const beam=(offset,y,depth,height,width,color,make=box)=>
      make(p.x+p.nx*offset,y,p.y+p.ny*offset,depth,height,width,color,-p.angle);
    for(const d of [-1,1]){
      beam(d*span,3.45,1.08,7.3,.76,'#263244');
      beam(d*span,3.65,1.11,5.3,.17,d<0?left:right,light);
    }
    beam(0,6.8,.91,2.24,span*2+.76,'#111827');
    beam(0,5.66,.96,.06,span*2+.76,left,light);
    const board=texture(1536,(g,n)=>{
      g.fillStyle='#111c31';g.fillRect(0,0,n,160);
      for(let i=0;i<2;i++){
        g.save();g.translate(i?n:0,0);g.scale(i?-1:1,1);g.transform(1,0,-.47,1,0,0);
        g.fillStyle=i?right:left;
        for(let j=0;j<5;j++)g.fillRect(j*52,0,39-j*5,160);
        g.restore();
      }
      g.textAlign='center';g.fillStyle='#f4f9ff';g.font='italic 900 89px Arial';
      g.fillText('NEON CIRCUIT',597,112,640);
      g.fillStyle=left;g.fillRect(951,39,5,82);
      g.font='bold 63px "Microsoft YaHei",sans-serif';g.fillText(t.name.split(' ·')[0],1117,105,265);
    },160);
    const face=(map,w,h,y)=>{
      const sign=mesh(scene,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),
        p.x-.47*cos(p.angle),y,p.y-.47*sin(p.angle));
      sign.rotation.y=-p.angle-PI/2;
    };
    face(board,2*span+.74,2.12,6.8);
    const signals=texture(512,g=>{
      g.fillStyle='#0a101e';g.fillRect(0,0,512,96);
      g.shadowBlur=21;g.shadowColor='#0bff97';g.fillStyle='#68ffd2';
      for(let i=0;i<5;i++){
        g.beginPath();g.arc(56+100*i,48,23,0,2*PI);g.fill();
      }
    },96);
    face(signals,4.5,.85,5.18);
  }
  function rebuild(t){
    if(scene){
      const resources=new Set();
      scene.traverse(o=>{
        if(!o.isMesh)return;
        if(o.isInstancedMesh)resources.add(o);
        resources.add(o.geometry);resources.add(o.material);
        if(o.material.map)resources.add(o.material.map);
      });
      resources.add(scene.userData.reflection);
      resources.forEach(r=>r.dispose());
    }
    current=t;cache=[];scene=new T.Scene();
    const theme=Math.max(0,Circuit.layouts.findIndex(l=>t.name.startsWith(l[0])));
    const [top,horizon,ground,asphalt,left,right]=themes[theme]||themes[0],day=theme>0&&theme<4||theme===6;
    const random=Circuit.rng(431+theme);
    scene.background=new T.Color(horizon);
    if(!t.studio)scene.fog=new T.FogExp2(horizon,theme===2?.008:day?.0045:.005);
    scene.add(new T.HemisphereLight(day?0xfff7eb:0xbad9ff,0x8682ac,day?1.8:1.15));
    const sunlight=new T.DirectionalLight(day?0xffecd3:0x94baff,day?2.5:1.5);
    sunlight.position.set(-50,70,-30);scene.add(sunlight);
    scene.userData.reflection=reflection(t.studio,day,top,horizon,ground,left,right);
    if(t.studio)return showroom();
    panorama(theme);
    const city=[0,3,5].includes(theme),terrain=lit(ground),base=city?-9:-.42;
    if(theme===1){
      terrain.map=texture(512,(g,n)=>{
        g.fillStyle='#5fcbd8';g.fillRect(0,0,n,n);
        for(let i=0;i<6200;i++){
          g.fillStyle=random()<.55?'#04659757':'#d2fffda0';
          g.fillRect(random()*n,random()*n,random()*18+1,random()*2);
        }
      });
      terrain.color.set('#ffffff');terrain.shininess=75;
      terrain.map.wrapS=terrain.map.wrapT=T.RepeatWrapping;
      terrain.map.repeat.set(45,45);terrain.map.anisotropy=8;
    }
    mesh(scene,new T.PlaneGeometry(1400*t.scale,1400*t.scale),terrain,240*t.scale,base,185*t.scale).rotation.x=-PI/2;
    const roadTex=texture(512,(g,n)=>{
      g.fillStyle=asphalt;g.fillRect(0,0,n,n);
      for(let i=0;i<48000;i++){
        g.fillStyle=random()<.5?'#ffffff16':'#00000022';g.fillRect(random()*n,random()*n,1,2);
      }
      for(const x of [97,160,352,415]){
        const shadow=g.createLinearGradient(x-26,0,x+26,0);
        shadow.addColorStop(0,'#00000000');shadow.addColorStop(.5,'#00000043');shadow.addColorStop(1,'#00000000');
        g.fillStyle=shadow;g.fillRect(x-26,0,52,n);
      }
      for(const x of [30,478,254]){
        g.fillStyle='#f7efe1dc';g.fillRect(x,0,4,x===254?150:n);
      }
      for(let i=0;i<1500;i++){
        g.fillStyle=random()<.5?'#0000000f':'#ffffff0c';
        g.fillRect(random()*n,random()*n,1+random()*4,15+random()*50);
      }
      if(!day)for(const x of [0,512]){
        const color=x?right:left,light=g.createLinearGradient(x,0,256,0);
        light.addColorStop(0,color+'b0');light.addColorStop(.34,color+'3d');light.addColorStop(1,color+'00');
        g.fillStyle=light;g.fillRect(x?256:0,0,256,n);
        for(let i=0;i<900;i++){
          const d=random()**2*188;
          g.globalAlpha=.24*(1-d/188)*random();g.fillStyle=color;
          g.fillRect(x?480-d:32+d,random()*n,random()*4,5+random()*74);
        }
        g.globalAlpha=1;
      }
    });
    roadTex.wrapT=T.RepeatWrapping;roadTex.anisotropy=8;
    function ribbon(a,b,h,k,material){
      const v=[],uv=[],indices=[];
      for(let i=0;i<=t.size;i++){
        const p=t.at(i);
        v.push(p.x+a*p.nx,h,p.y+a*p.ny,p.x+b*p.nx,k,p.y+b*p.ny);
        uv.push(0,i/4,1,i/4);
        const j=2*i;if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
      material.side=T.DoubleSide;mesh(scene,geo,material);
    }
    ribbon(-t.w,t.w,0,0,new T.MeshPhongMaterial({map:roadTex,shininess:day?18:42,specular:day?0x12121a:0x303042}));
    const rail=texture(128,(g,w)=>{
      g.fillStyle=day?'#75839a':'#20283d';g.fillRect(0,0,w,w);
      for(const y of [8,36,65,96]){
        g.fillStyle='#060f2077';g.fillRect(0,y,w,10);
        g.fillStyle='#ffffff49';g.fillRect(0,y,w,3);
      }
      g.fillStyle='#1c2431';g.fillRect(0,0,5,w);
    });
    rail.wrapS=T.RepeatWrapping;rail.repeat.set(3,1);rail.rotation=PI/2;rail.offset.y=1;
    for(const d of [-1,1]){
      ribbon(d*t.w,d*t.w,-.3,.86,new T.MeshLambertMaterial({map:rail}));
      ribbon(d*t.w,d*(t.w+.35),.86,.86,bright(d<0?left:right));
      ribbon(d*t.w,d*t.w,.76,.86,bright(d<0?left:right));
    }
    if(theme===1){
      for(const d of [-1,1])ribbon(d*t.w,d*(t.w+11),-.1,-.39,lit('#e4c28a'));
    }
    const batches=new Map();
    function prop(kind,x,y,z,w,h,l,color,angle=0){
      if(!batches.has(kind))batches.set(kind,[]);
      batches.get(kind).push({x,y,z,w,h,l,color,angle});
    }
    const box=(...args)=>prop('box',...args),light=(...args)=>prop('light',...args),stands=(...args)=>prop('stands',...args);
    gantry(t,left,right,box,light);
    function tower(x,z,h,w){
      prop('building',x,(h+base)/2,z,w,h-base,w,theme===3?'#ffe8d6':'#c5c4f1');
      prop('building',x,base+5,z,w+5,10,w+5,'#8390ad');
      const col=random()<.5?left:right;
      for(let j=3;j<h;j+=5)if(random()<.35)light(x,j,z,w+.12,.15,w+.12,day?'#b4c3d3':col);
      light(x+w/2,h/2,z,.21,h,.21,col);
      box(x,h+.35,z,w*.7,1.5,w*.74,'#384057');
      if(random()<.45)light(x,h+2,z,.11,6,.11,col);
    }
    const start=t.at(0);
    for(let j=0;j<24;j++)for(let k=0;k<2;k++){
      const off=t.w*((j+.5)/12-1);
      box(start.x+off*start.nx+k*.72*cos(start.angle),.014,start.y+off*start.ny+k*.72*sin(start.angle),.72,.02,t.w/12,(j+k)%2?'#fafafa':'#161625',-start.angle);
    }
    t.path.forEach((p,i)=>{
      for(const d of [-1,1]){
        const side=(offset,h,w,height,l,col,fn=box)=>fn(p.x+p.nx*offset*d,h,p.y+p.ny*offset*d,w,height,l,col,-p.angle);
        side(t.w-.42,.022,3.04,.036,.82,i%4<2?'#ed4253':'#e4e2de');
        if(i%2===0)side(t.w-.025,.57,.26,.13,.06,day?'#fff4c1':d<0?left:right,light);
        const lamp=i%(day?12:7)===0;
        if(lamp){
          side(t.w+.12,3.24,.15,6.6,.15,'#354055');
          side(t.w-.83,6.41,.25,.17,2.1,'#243346');
          side(t.w-1.31,6.3,.22,.092,1.12,day?'#fff6c4':d<0?left:right,light);
        }
        const angle=sin(t.at(i+6*t.scale).angle-p.angle);
        if(!lamp&&i%(t.scale>1?5:3)===0&&angle*d<-.23){
          side(t.w+.2,1.26,.11,1.3,.11,'#202634');
          prop('turn',p.x+p.nx*d*(t.w+.2),1.9,p.y+p.ny*d*(t.w+.2),1.75,1.35,1,'#ffffff',-p.angle-PI/2-d*.43+(d>0?PI:0));
        }
        const r=t.w+5+random()*(theme===1?4:13),x=p.x+p.nx*d*r,z=p.y+p.ny*d*r;
        if(t.mask[Math.round(z)*t.stride+Math.round(x)])continue;
        if(theme===5&&i%16===0){
          side(t.w+1,5,.6,10,.6,'#3c3467');
          side(t.w+1,5,.26,10,.7,d<0?left:right,light);
          if(d===1)side(0,10,.4,.4,2*t.w+2,i%32?left:right,light);
          tower(x+14*p.nx*d,z+14*p.ny*d,18+random()*65,13);
        }else if(theme===6&&i%5===0&&i%100<55){
          for(let row=0;row<5;row++)side(t.w+4+row*1.25,.6+row*.8,14.95,1.45,1.3,'#ffffff',stands);
          side(t.w+7,6.7,15,.25,9,'#eef7ff');
          side(t.w+10,3.2,.36,7,.45,'#475368');
        }else if(theme===2||theme===4||theme===1&&i%5===0){
          const palm=theme===1,h=palm?7+random()*5:5+random()*11;
          const tint=theme===4?'#a4c9ff':random()<.5?'#d0e3da':'#ffffff';
          const a=random()*PI;
          for(const turn of palm?[-p.angle-PI/2-d*.57]:[a,a+PI/2])
            prop('tree',x,h/2-.52,z,h*(palm?.69:.5),h,1,tint,turn);
          prop('shade',x,palm?-.095:-.39,z,h*.86,1,h*.68,'#000000',a);
        }else if(theme===3&&i%11===0||theme===0&&i%19===0){
          const v=t.w+16;
          const bx=p.x+p.nx*d*v,bz=p.y+p.ny*d*v;
          if(!t.path.some(q=>Math.hypot(q.x-bx,q.y-bz)<t.w+9))tower(bx,bz,12+random()*36,11);
        }
      }
    });
    const dummy=new T.Object3D();
    for(const [kind,items] of batches){
      const flat=kind==='tree'||kind==='turn'||kind==='shade';
      const geo=flat?new T.PlaneGeometry():new T.BoxGeometry();
      const mat=flat||kind==='light'||kind==='building'&&!day?bright('white'):new T.MeshLambertMaterial();
      if(kind==='shade'){
        geo.rotateX(-PI/2);mat.transparent=true;mat.depthWrite=false;mat.opacity=.56;
        mat.map=texture(64,g=>{
          const blur=g.createRadialGradient(32,32,0,32,32,32);
          blur.addColorStop(0,'#000');blur.addColorStop(1,'#0000');
          g.fillStyle=blur;g.fillRect(0,0,64,64);
        });
      }
      if(kind==='building'){
        mat.map=texture(256,(g,n)=>{
          g.fillStyle='#151b32';g.fillRect(0,0,n,n);
          for(let x=0;x<256;x+=14)for(let y=0;y<256;y+=8){
            g.fillStyle=day?random()<.5?'#587293':'#8ea8bb':random()<.32?random()<.6?'#ffdb9c':'#98bff5':'#292e50';
            g.fillRect(x,y,12,6);
          }
        });
      }
      if(kind==='turn')mat.map=texture(128,g=>{
        g.fillStyle='#151d27';g.fillRect(0,0,128,128);
        g.strokeStyle='#ffcc43';g.lineWidth=15;
        for(const x of [18,66]){
          g.beginPath();g.moveTo(x,17);g.lineTo(x+36,64);g.lineTo(x,111);g.stroke();
        }
      });
      if(kind==='stands')mat.map=texture(512,g=>{
        g.fillStyle='#2e3449';g.fillRect(0,0,512,64);
        for(let x=4;x<512;x+=18){
          g.fillStyle=['#e65141','#3373ba','#e7e1d9','#ffc434','#1b1f26'][Math.floor(random()*5)];
          g.fillRect(x,19,14,32);g.fillStyle='#d5aa8a';g.fillRect(x+2,7,10,11);
        }
        g.fillStyle='#e4403f';g.fillRect(0,50,512,14);
      },64);
      const group=new T.InstancedMesh(geo,mat,items.length);
      if(kind==='tree'){
        const leaves=atlas('foliage',group);
        leaves.repeat.x=.33;leaves.offset.x=(theme===1?2:theme===4?1:0)/3+.0015;
        mat.alphaTest=.46;
      }
      items.forEach(({x,y,z,w,h,l,color,angle},i)=>{
        dummy.position.set(x,y,z);dummy.scale.set(w,h,l);dummy.rotation.y=angle;dummy.updateMatrix();
        group.setMatrixAt(i,dummy.matrix);group.setColorAt(i,new T.Color(color));
      });
      scene.add(group);
    }
  }
  function vehicle(id){
    const model=new T.Group();scene.add(model);
    const paint=lit('#cee6fa',92),dark=lit('#181e29',42),glass=lit('#0c1e32',125),rim=lit('#aebfce',85),red=bright('#ff2444');
    const tyre=lit('#10141a',12),trim=lit('#465161',62),lamp=bright('#e5fbff'),black=bright('#080b11');
    tyre.specular.setHex(0x1d2228);dark.specular.setHex(0x454b54);
    const box=(x,y,z,w,h,l,m)=>mesh(model,new T.BoxGeometry(w,h,l),m,x,y,z);
    const bar=(a,b,w,h,m)=>{
      const u=new T.Vector3(...a),v=new T.Vector3(...b),p=u.clone().lerp(v,.5);
      const o=box(p.x,p.y,p.z,w,h,u.distanceTo(v),m);o.lookAt(v);return o;
    };
    const bead=(d,points,r,m)=>{
      const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x*d,y,z)));
      mesh(model,new T.TubeGeometry(path,16,r,5,false),m);
    };
    for(const mat of [paint,glass,rim]){
      mat.envMap=scene.userData.reflection;mat.combine=T.MixOperation;mat.reflectivity=mat===glass?.37:mat===paint?.19:.29;
    }
    // Cut the arches into the side panels, keeping the hood lower than the fenders.
    const axles=[-1.34,1.35];
    function hull(rows,m){
      const body=m===paint,pos=[],idx=[],zs=new Set(rows.map(row=>row[0]));
      if(body)for(const axle of axles){
        for(let i=-12;i<=12;i++)zs.add(axle+.381*sin(i*PI/24));
        zs.add(axle-.39);zs.add(axle+.39);
      }
      const sections=Array.from(zs).sort((a,b)=>a-b);
      let j=1,n;
      sections.forEach((z,i)=>{
        while(rows[j][0]<z)j++;
        const a=rows[j-1],b=rows[j],f=(z-a[0])/(b[0]-a[0]);
        const [,w,low,h,r]=a.map((v,k)=>v+(b[k]-v)*f);
        const dz=Math.min(...axles.map(v=>Math.abs(z-v)));
        const cut=dz<=.38101?.35+Math.sqrt(Math.max(0,.381**2-dz**2)):low;
        const flare=Math.max(0,1-(dz/.68)**2);
        const x=w+(1.038-w)*flare,y=Math.max(h+.012,cut+.056);
        const depth=y-cut,tuck=Math.min(.09,depth*.15);
        const side=body?
          [[.69,low],[.717,cut],[x-.025-tuck,cut],[x-tuck,cut+depth*.066],
           [x-tuck*.58,cut+depth*.32],[x-.003,cut+depth*.61],[x,cut+depth*.72],
           [x-.012,y-depth*.1],[x-.032,y-depth*.036],[x-.069,y],[Math.min(x-.098,r),h],[r*.65,h+.009]]:
          [[w*.92,low],[w,low+(h-low)*.28],[r+.62*(w-r),h-(h-low)*.21],[r+.25*(w-r),h-.018],[r,h],[r*.58,h+.018]];
        const ring=[...side,...side.slice().reverse().map(([x,y])=>[-x,y])];
        n=ring.length;
        for(const [x,y] of ring)pos.push(x,y,z);
        if(i)for(let k=0;k<n;k++){
          const p=n*(i-1)+k,q=n*(i-1)+(k+1)%n;
          idx.push(p,q,p+n,q,q+n,p+n);
        }
      });
      // Separate caps keep the bumper creases independent of the side normals.
      for(const end of [0,n*(sections.length-1)]){
        const start=pos.length/3;
        pos.push(...pos.slice(3*end,3*(end+n)));
        for(let i=1;i<n-1;i++)idx.push(start,start+i+(end?0:1),start+i+(end?1:0));
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
      mesh(model,geo,m);
    }
    const wheels=[],wing=new T.Group();
    model.add(wing);
    if(id){
      const zonda=id===2,f80=id===3,w1=id===4,divo=id===5;
      const accent=lit(zonda?'#ffc352':f80?'#242532':w1?'#ff9a28':divo?'#00bbff':'#00e4cc',70);
      function disc(x,y,z,r,m){
        return mesh(model,new T.CircleGeometry(r,24),m,x,y,z);
      }
      hull(f80?
        [[-2.2,.95,.14,.48,.9],[-1.62,.99,.16,.71,.94],[-.45,.98,.13,.72,.86],[.63,.98,.14,.74,.92],[1.37,1,.14,.9,.96],[2.16,.99,.23,.84,.94]]:
        w1?
        [[-2.2,.69,.16,.38,.55],[-1.64,.95,.14,.62,.51],[-1.26,.99,.17,.74,.63],[0,.84,.16,.57,.57],[1.34,1,.16,.91,.65],[1.82,.98,.2,.81,.7],[2.16,.89,.31,.69,.72]]:
        divo?
        [[-2.2,.78,.16,.56,.49],[-1.82,.94,.17,.7,.62],[-1.27,1,.18,.82,.67],[0,.94,.16,.71,.76],[1.39,1,.17,.96,.74],[2.16,.94,.18,.82,.81]]:
        zonda?
        [[-2.2,.76,.17,.39,.54],[-1.84,.96,.14,.51,.51],[-1.28,.99,.15,.67,.54],[-.65,.88,.17,.61,.65],[.42,.9,.15,.64,.64],[1.3,1,.14,.84,.66],[2.04,.96,.2,.84,.82],[2.18,.86,.32,.77,.78]]:
        [[-2.2,.74,.16,.46,.56],[-1.84,.94,.14,.6,.66],[-1.33,.99,.15,.76,.71],[-.46,.93,.14,.68,.7],[.36,.97,.16,.7,.73],[1.3,1,.16,.87,.78],[2.16,.96,.24,.8,.87]],paint);
      hull([[-1.16,.56,.47,.65,.48],[-.77,.63,.53,.89,.5],[-.49,.67,.54,1.04,.49],[-.27,.68,.56,1.14,.48],
        [-.09,.68,.57,1.17,.48],[.29,.65,.57,1.18,.46],[.52,.64,.58,1.15,.45],[.92,.61,.59,1.01,.43],[1.69,.56,.71,.81,.5]],glass);
      if(id<=2||w1)hull([[-.22,.16,1.14,1.31,.1],[.28,.17,1.12,1.32,.1],[1.56,.24,.76,.91,.19]],dark);
      if(f80){
        box(0,1.17,.14,1.04,.06,.6,paint);
        box(0,.46,-2.206,1.81,.133,.04,dark);
        for(let i=0;i<4;i++)box(0,.726+i*.001,-1.526+i*.073,1.027-i*.093,.023,.054,dark);
      }
      if(divo){
        disc(0,.384,-2.217,.202,black).scale.y=1.166;
        const grille=mesh(model,new T.TorusGeometry(.204,.015,6,36),rim,0,.384,-2.22);
        grille.scale.y=1.16;
        for(let i=-3;i<=3;i++)box(.049*i,.378,-2.224,.011,.437-.016*i*i,.009,trim);
        bar([0,1.18,.26],[0,.88,2],.05,.15,accent);
      }
      box(0,.535,2.17,1.84,.397,.101,dark);
      box(0,.528,2.219,1.78,.337,.012,black);
      for(let j=0;j<7;j++)box(0,.386+j*.046,2.226,1.72,.009,.008,trim);
      box(0,.744,2.181,1.78,.028,.096,paint);
      box(0,.731,2.235,.38,.026,.014,red);
      if(!divo){
        box(0,.306,-2.209,zonda?.72:f80?1.32:.91,.164,.026,dark);
        for(let j=-3;j<=3;j++)box(j*.093,.31,-2.226,.018,.128,.023,rim);
      }
      box(0,.157,-2.04,1.85,.052,.45,dark);
      box(0,.152,-2.268,1.82,.014,.016,accent);
      box(0,.206,1.99,1.94,.08,.51,dark);
      for(let j=-4;j<=4;j++)box(j*.205,.233,2.143,.026,.206,.249,dark).rotation.x=-.26;
      for(const d of [-1,1]){
        {
          bead(d,[[.555,.739,-1.01],[.551,.889,-.77],[.535,1.061,-.47],[.502,1.169,-.17],[.482,1.182,.369]],.022,paint);
          bead(d,[[.482,1.182,.369],[.577,1.104,.479],[.641,.912,.632],[.657,.739,.721]],.026,dark);
          bar([d*.64,.74,-.52],[d*1.02,.88,-.49],.047,.053,dark);
          box(d*1.02,.89,-.5,.17,.071,.132,paint);
          box(d*1.02,.89,-.432,.143,.056,.009,glass);
          box(d*.94,.184,0,.14,.104,1.95,dark);
          bar([d*1,.191,-.97],[d*1,.191,.963],.025,.019,accent);
          bar([d*.949,.286,-.19],[d*.993,.633,.837],.066,.166,dark);
          for(let i=0;i<3;i++)bar([d*.999,.385+i*.054,.315+i*.066],[d*1.026,.525+i*.054,.794],.017,.013,trim);
          box(d*.62,.295,-2.204,.239,.113,.038,dark);
          if(zonda){
            for(const x of [.654,.788]){
              const l=disc(d*x,.459,-2.115,.061,lamp);
              l.rotation.x=PI+.39;
            }
          }else if(f80){
            box(d*.665,.469,-2.232,.42,.042,.022,lamp);
          }else if(divo){
            box(d*.608,.506,-2.207,.355,.091,.021,dark);
            bar([d*.352,.259,-2.22],[d*.81,.278,-2.193],.023,.032,accent);
            for(let j=0;j<4;j++)box(d*(.49+j*.083),.506,-2.22,.058,.041,.025,lamp);
          }else{
            const y=w1?.429:.499;
            bar([d*.581,y,-2.137],[d*.826,.635,-1.66],.16,.055,dark);
            bead(d,[[.683,y+.049,-2.09],[.589,y+.043,-2.114],[.636,(y+.707)/2,-1.937],[.775,.677,-1.66]],.016,lamp);
          }
          if(id===1||w1)bar([d*.25,.493,-2.16],[d*.39,.748,-1.37],.132,.033,dark);
          bar([d*.639,.722,.295],[d*.823,.841,1.46],.076,.062,paint);
          for(let j=0;j<6;j++)box(d*.408,1.055-j*.04,.86+j*.138,.296,.023,.088,dark).rotation.x=.29;
        }
        if(divo){
          for(let j=0;j<8;j++){
            box(d*(.2+j*.09),.62+j*.009,2.24,.057,.07+.054*(j%2),.046,red).rotation.z=.35*d;
          }
          bead(d,[[.531,1.13,.22],[.81,.963,.826],[.997,.855,.962],[1.067,.733,.966],[1.025,.395,.76],[.99,.23,.02]],.026,accent);
          box(d*.685,.33,2.25,.39,.04,.04,accent);
        }else if(f80){
          box(d*.66,.659,2.24,.51,.047,.04,red);
          box(d*.89,.59,2.24,.052,.14,.04,red);
          bar([d*.49,1.18,.34],[d*.92,.86,1.86],.154,.1,paint);
          box(d*.67,.79,2.16,.65,.074,.15,paint);
        }else if(w1){
          bar([d*.31,.52,2.24],[d*.88,.69,2.24],.049,.04,red);
          bar([d*.88,.69,2.24],[d*.88,.45,2.24],.049,.04,red);
          bar([d*.88,.45,2.24],[d*.67,.38,2.24],.04,.04,red);
          bead(d,[[.891,.246,-.64],[.886,.353,-.297],[.962,.55,.43],[1.009,.74,.96]],.04,paint);
        }else if(zonda){
          for(const x of [.59,.785]){
            disc(d*x,.6,2.23,.092,trim);disc(d*x,.6,2.234,.077,red);disc(d*x,.6,2.237,.048,dark);
            disc(d*x,.6,2.239,.022,red);
          }
          bar([d*.16,.857,1.53],[d*.16,.843,2.03],.052,.029,accent);
          bar([d*.13,.52,-2.1],[d*.13,.68,-1.12],.054,.034,accent);
        }else{
          for(let j=0;j<3;j++)bar([d*(.38+j*.175),.63,2.24],[d*(.535+j*.175),.69,2.24],.033,.047,red);
          bar([d*.39,.585,2.24],[d*.89,.63,2.24],.028,.023,red);
          box(d*.66,.42,2.235,.53,.025,.024,accent);
        }
        const post=box(d*.51,.92,1.95,.038,.4,.115,dark);post.rotation.x=.2;wing.attach(post);
        const tip=box(d*.958,1.12,1.96,.024,.123,.356,accent);tip.rotation.x=-.08;wing.attach(tip);
      }
      const blade=box(0,1.12,1.96,1.93,.046,.322,dark);blade.rotation.x=-.08;wing.attach(blade);
      wing.attach(box(0,1.136,2.12,1.92,.02,.025,accent));
      if(id===1)bar([0,1.24,.48],[0,.96,1.78],.046,.26,paint);
      for(const x of divo?[-.27,-.09,.09,.27]:zonda?[-.092,.092]:id===1?[0]:[-.123,.123])for(const y of zonda?[.499,.68]:[divo?.4:.53]){
        const rad=zonda||divo?.087:id===1?.148:.114;
        disc(x,y,2.25,rad,rim);disc(x,y,2.254,rad*.84,black);
        mesh(model,new T.TorusGeometry(rad*.86,.007,5,24),trim,x,y,2.256);
      }
      if(zonda)rim.color.set('#eaba63');
      const s=Circuit.specs[id];model.scale.set(s.width/2.12,1,s.length/4.52);
    }else{
      hull([[-2.2,.89,.195,.56,.78],[-2.07,.938,.176,.627,.81],[-1.39,.99,.16,.761,.78],
        [-.8,.98,.163,.794,.8],[.55,.982,.165,.841,.8],[1.39,1,.18,.885,.83],[2.04,.975,.2,.83,.841],[2.17,.938,.26,.803,.82]],paint);
      hull([[-1.14,.83,.68,.777,.76],[-.32,.78,.73,1.197,.66],[.57,.77,.74,1.204,.67],[1.54,.86,.78,.852,.76]],glass);
      box(0,1.219,.12,1.39,.042,.92,paint);
      for(let j=0;j<7;j++)box(0,1.194-j*.047,.68+j*.133,1.37+j*.031,.027,.104,dark).rotation.x=.13;
      box(0,.594,2.166,1.882,.357,.094,dark);
      box(0,.35,2.172,1.827,.163,.113,tyre);
      box(0,.427,2.219,1.85,.017,.027,trim);
      box(0,.823,2.102,1.902,.056,.186,paint);
      box(0,.56,2.22,.44,.163,.025,black);
      box(0,.749,2.219,.367,.021,.017,red);
      box(0,.439,-2.187,1.823,.243,.084,dark);
      box(0,.269,-2.131,1.868,.082,.216,tyre);
      for(let i=0;i<5;i++)box(0,.388+i*.035,-2.236,.715,.012,.02,trim);
      const plate=texture(256,(g,n)=>{
        g.fillStyle='#ffedba';g.fillRect(0,0,n,80);
        g.fillStyle='#151924';g.font='bold 70px monospace';g.fillText('EB-07',21,64);
      },80);
      mesh(model,new T.PlaneGeometry(.394,.121),new T.MeshBasicMaterial({map:plate}),0,.56,2.235);
      const amber=bright('#ffa22e');
      for(const d of [-1,1]){
        bar([d*.671,1.21,.57],[d*.824,.863,1.55],.092,.058,paint);
        bar([d*.67,1.214,-.327],[d*.763,.787,-1.114],.048,.04,paint);
        bar([d*.681,1.205,-.327],[d*.684,1.211,.57],.048,.043,paint);
        bead(d,[[.688,1.211,.362],[.738,1.111,.405],[.772,.982,.433],[.788,.822,.46]],.023,dark);
        bead(d,[[.815,.794,-.959],[.793,.837,-.356],[.795,.847,.465],[.843,.876,1.339]],.011,trim);
        box(d*.966,.883,-.59,.211,.095,.149,dark);
        box(d*.967,.883,-.511,.174,.061,.012,glass);
        box(d*.964,.224,0,.079,.113,1.943,tyre);
        box(d*.993,.545,0,.033,.061,1.979,dark);
        box(d*.99,.696,.54,.036,.033,.188,dark);
        for(const z of [-.795,.694])bead(d,[[.919,.272,z],[.968,.474,z+.017],[.986,.663,z+.051],[.976,.755,z+.056]],.006,trim);
        for(let j=0;j<4;j++)bar([d*.827,.867,.594+j*.13],[d*.753,1.122-j*.04,.544+j*.13],.023,.025,dark);
        for(const x of [.506,.732]){
          box(d*x,.471,-2.233,.214,.131,.033,trim);
          box(d*x,.471,-2.254,.18,.097,.018,lamp);
        }
        box(d*.729,.34,-2.241,.21,.032,.025,amber);
        box(d*.586,.601,2.219,.648,.212,.029,black);
        for(let i=0;i<8;i++){
          const x=d*(.315+i*.077);
          box(x,.642,2.24,.067,.073,.024,i===7?amber:red);
          box(x,.558,2.24,.067,.057,.024,i<2?lamp:red);
        }
        box(d*.621,.258,2.21,.246,.083,.129,trim);
        box(d*.621,.258,2.278,.216,.057,.01,black);
      }
    }
    // Bake rigid parts once, keeping the four rims and active spoiler independent.
    function batch(root){
      const groups=new Map();
      for(const part of root.children){
        if(!part.isMesh||part.material.map)continue;
        if(!groups.has(part.material))groups.set(part.material,[]);
        groups.get(part.material).push(part);
      }
      for(const [mat,parts] of groups){
        if(parts.length<2)continue;
        const xyz=[],normals=[],indices=[];
        for(const part of parts){
          part.updateMatrix();
          const geo=part.geometry.applyMatrix4(part.matrix),base=xyz.length/3;
          xyz.push(...geo.attributes.position.array);normals.push(...geo.attributes.normal.array);
          for(const i of geo.index.array)indices.push(base+i);
          root.remove(part);geo.dispose();
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
        g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(indices);
        mesh(root,g,mat);
      }
    }
    const rotor=texture(128,g=>{
      g.fillStyle='#0b0f15';g.fillRect(0,0,128,128);g.translate(64,64);
      for(let i=51;i>12;i-=3){
        g.fillStyle=i%2?'#69727c':'#484f57';g.beginPath();g.arc(0,0,i,0,7);g.fill();
      }
      for(let i=0;i<32;i++){
        g.rotate(PI/16);g.fillStyle='#151a21';g.fillRect(42,0,3,3);g.fillRect(35,3,3,3);
      }
      g.fillStyle=id===2?'#dfbf70':'#e14029';g.fillRect(33,-22,17,44);
    });
    const brakes=new T.MeshPhongMaterial({map:rotor,shininess:40});
    const radius=id?.255:.231,spokes=[14,5,9,5,6,8][id],hub=new T.Group();
    mesh(hub,new T.TorusGeometry(radius-.006,.013,6,40),rim);
    mesh(hub,new T.TorusGeometry(.047,.011,6,24),rim,0,0,.009);
    mesh(hub,new T.CircleGeometry(.038,20),trim,0,0,.008);
    for(let i=0;i<spokes;i++){
      const angle=i*2*PI/spokes;
      for(const fork of spokes<=6?[-1,1]:[0]){
        const arm=mesh(hub,new T.BoxGeometry(fork?.016:id?.023:.015,radius-.038,.023),rim,
          -(radius+.036)/2*sin(angle+fork*.126),(radius+.036)/2*cos(angle+fork*.126),.002);
        arm.rotation.z=angle+fork*.18;
      }
    }
    batch(hub);
    const profile=[[radius,-.13],[.318,-.13],[.343,-.115],[.35,-.096],[.35,.096],
      [.344,.117],[.324,.13],[.288,.134],[radius,.127],[radius,.066]].map(p=>new T.Vector2(...p));
    for(const d of [-1,1])for(const z of axles){
      mesh(model,new T.LatheGeometry(profile,36),tyre,d*.899,.35,z).rotation.z=-d*PI/2;
      mesh(model,new T.CircleGeometry(.38,36),black,d*.726,.35,z).rotation.y=d*PI/2;
      mesh(model,new T.CircleGeometry(radius,36),brakes,d*1.001,.35,z).rotation.y=d*PI/2;
      const wheel=hub.clone();wheel.position.set(d*1.03,.35,z);wheel.rotation.y=d*PI/2;
      model.add(wheel);wheels.push(wheel);
    }
    batch(model);batch(wing);
    const haze=texture(128,g=>{
      const a=g.createRadialGradient(64,64,0,64,64,64);
      a.addColorStop(0,'#fff');a.addColorStop(.32,'#ffffff94');a.addColorStop(1,'#ffffff00');
      g.fillStyle=a;g.fillRect(0,0,128,128);
    });
    const halo=(color,opacity)=>new T.MeshBasicMaterial({map:haze,color,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false,opacity});
    const glow=halo('#ff1028',.42),spill=halo('#ff2035',.15),headlight=halo('#b8ebff',.37);
    for(const d of [-1,1]){
      mesh(model,new T.PlaneGeometry(1.15,.51),glow,d*.62,.609,2.275);
      mesh(model,new T.PlaneGeometry(1.16,1.83),spill,d*.62,.04,2.4).rotation.x=-PI/2;
      const light=mesh(model,new T.PlaneGeometry(.75,.295),headlight,d*.647,.492,id===1||id===2||id===4?-2.147:-2.27);
      light.rotation.y=PI;if(id===1||id===4)light.rotation.x=.7;
    }
    const shadow=texture(128,g=>{
      g.filter='blur(6px)';g.fillStyle='#000e';g.fillRect(17,16,94,96);
      g.filter='blur(2px)';g.fillRect(20,20,88,88);
      for(const x of [16,97])for(const y of [30,83])g.fillRect(x,y,15,15);
    });
    mesh(model,new T.PlaneGeometry(2.95,5.96),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),0,.037,0).rotation.x=-PI/2;
    return {model,paint,red,wheels,wing,glow,spill};
  }
  const studio={studio:true,name:'车库',step:1};
  function render(t,c,others,orbit){
    if(orbit)t=studio;
    if((!orbit&&quality.value==='flat')||failed){hide();return false}
    if(!window.THREE){
      if(!loading){
        loading=true;
        const s=document.createElement('script');s.src='../assets/circuit/vendor/three.min.js';
        s.onload=()=>draw();s.onerror=()=>{failed=true;hide()};document.head.append(s);
      }
      return false;
    }
    try{
      if(!renderer)init();
      if(t!==current)rebuild(t);
      stage.hidden=false;view.hidden=true;mini.canvas.hidden=!!orbit;if(!orbit)radar(t,c,others);
      const now=performance.now();
      if(now-last>46&&now-last<200)slow++;else slow=Math.max(0,slow-1);
      last=now;if(slow>15){scale=.68;slow=0}
      const w=Math.round(Math.min(1600,Math.max(640,canvas.clientWidth*devicePixelRatio))*
        (quality.value==='auto'?scale:quality.value==='low'?.55:1));
      if(canvas.width!==w)renderer.setSize(w,Math.round(w*.6),false);
      cache.forEach(o=>o.model.visible=false);
      [c,...others].forEach((car,i)=>{
        const key=car.model*10+i;
        const {model,paint,red,wheels,wing,glow,spill}=cache[key]||(cache[key]=vehicle(car.model));
        if(car.model&&car.model!==2){
          const lift=Circuit.clamp((car.v-17)/20,0,1);
          wing.position.y=-.27+.27*lift;
          wing.position.z=car.model===4?.29*lift:0;
        }
        model.visible=true;model.position.set(car.x,0,car.y);
        model.rotation.set(0,-car.angle-PI/2,-car.turn*.035,'YXZ');
        paint.color.set(i?car.color:car.paint||Circuit.specs[car.model].color);
        red.color.set(car.gas<0?'#ff9275':'#ff2444');
        glow.opacity=car.gas<0?.88:.42;spill.opacity=car.gas<0?.61:.15;
        for(const wheel of wheels)wheel.rotation.z=-Math.sign(wheel.position.x)*car.peak*t.step/.35;
      });
      const a=c.angle-.09*c.turn,dx=cos(a),dy=sin(a);
      camera.position.set(c.x-6.65*dx,2.72,c.y-6.65*dy);
      camera.lookAt(c.x+10*dx,.54,c.y+10*dy);
      if(orbit){
        camera.position.set(sin(orbit.a)*orbit.r,.75+orbit.r*.28,cos(orbit.a)*orbit.r);
        camera.lookAt(0,.61,0);
      }
      scene.userData.sky?.position.copy(camera.position);
      renderer.render(scene,camera);
      return true;
    }catch(e){console.warn('3D unavailable',e.message);failed=true;hide();return false}
  }
  return {render,hide};
})();
