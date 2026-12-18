'use strict';
// Only load WebGL for chase views. The simulation stays in metres in the XZ plane.
const World=(()=>{
  const view=document.getElementById('view'),canvas=document.getElementById('world');
  const quality=document.getElementById('quality'),{sin,cos,PI}=Math;
  let T,renderer,scene,camera,current,loading=false,failed=false,cache=[],last=0,slow=0,scale=1;
  const themes=[
    ['#080b29','#944378','#16142e','#1d2236','#16fbe8','#ff348e'],
    ['#329ee8','#ffeab5','#189ab7','#535663','#fff5ce','#ff622c'],
    ['#567888','#cee0ce','#394f44','#404953','#f6d58b','#eef0da'],
    ['#4586c0','#ffc396','#484854','#383a48','#ffb644','#fff5cf'],
    ['#040e26','#23768a','#acccdb','#202f48','#6dffde','#a1bdff'],
    ['#090827','#db527a','#140c28','#17172c','#ff31ba','#65deff'],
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
  function texture(size,paint){
    const el=document.createElement('canvas');el.width=el.height=size;
    paint(el.getContext('2d'),size);
    const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;return map;
  }
  function rebuild(t){
    if(scene){
      const resources=new Set();
      scene.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);if(o.material.map)resources.add(o.material.map)}});
      resources.forEach(r=>r.dispose());
    }
    current=t;cache=[];scene=new T.Scene();
    const theme=Math.max(0,Circuit.layouts.findIndex(l=>t.name.startsWith(l[0])));
    const [top,horizon,ground,asphalt,left,right]=themes[theme]||themes[0],day=theme>0&&theme<4||theme===6;
    const random=Circuit.rng(431+theme);
    scene.fog=new T.FogExp2(horizon,theme===2?.014:day?.005:.006);
    scene.add(new T.HemisphereLight(day?0xfff7eb:0xbad9ff,0x8682ac,day?1.8:1.15));
    const sunlight=new T.DirectionalLight(day?0xffecd3:0x94baff,day?2.5:1.5);
    sunlight.position.set(-50,70,-30);scene.add(sunlight);
    const skyTex=texture(1024,(g,n)=>{
      const grad=g.createLinearGradient(0,260,0,540);
      grad.addColorStop(0,top);grad.addColorStop(.9,horizon);grad.addColorStop(1,ground);
      g.fillStyle=grad;g.fillRect(0,0,n,n);
      if(!day){
        g.fillStyle='#ffffffbb';for(let j=0;j<1200;j++)g.fillRect(random()*n,random()*475,.9,1.4);
        if(theme===4)for(let i=0;i<n;i++){
          const y=425+42*sin(i*.024)+14*sin(i*.063);
          const glow=g.createLinearGradient(0,y-110,0,y);
          glow.addColorStop(0,'#38ffb000');glow.addColorStop(.91,'#49ffb785');glow.addColorStop(1,'#55ffe000');
          g.fillStyle=glow;g.fillRect(i,y-110,1,110);
        }
      }
      g.fillStyle=day?'#fffde0':'#ffd8cf';g.beginPath();g.ellipse(210,442,12,24,0,0,7);g.fill();
    });
    skyTex.mapping=T.EquirectangularReflectionMapping;
    scene.userData.reflection=skyTex;
    const sky=mesh(scene,new T.SphereGeometry(450,64,40),new T.MeshBasicMaterial({map:skyTex,side:T.BackSide,fog:false}));
    scene.userData.sky=sky;
    if(t.studio){
      scene.fog=null;
      const key=new T.DirectionalLight(0xfff2df,2.3);key.position.set(5,6,5);scene.add(key);
      mesh(scene,new T.CylinderGeometry(8,8,.1,96),lit('#26354a'),0,-.05,0);
      for(const rad of [2.9,3,6])mesh(scene,new T.RingGeometry(rad,rad+.016,120),bright('#4ceedd'),0,.01,0).rotation.x=-PI/2;
      return;
    }
    mesh(scene,new T.PlaneGeometry(1400*t.scale,1400*t.scale),lit(ground),240*t.scale,-.42,185*t.scale).rotation.x=-PI/2;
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
      for(const x of [25,484,254]){
        g.fillStyle='#f7efe1dc';g.fillRect(x,0,4,x===254?172:n);
      }
      if(!day)for(const x of [0,512]){
        const light=g.createLinearGradient(x,0,256,0);
        light.addColorStop(0,x?right:left);light.addColorStop(1,'#00000000');g.globalAlpha=.24;g.fillStyle=light;g.fillRect(x?256:0,0,256,n);
      }
    });
    roadTex.wrapT=T.RepeatWrapping;roadTex.anisotropy=4;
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
    ribbon(-t.w,t.w,0,0,new T.MeshPhongMaterial({map:roadTex,shininess:18,specular:0x12121a}));
    for(const d of [-1,1]){
      ribbon(d*t.w,d*t.w,-.3,.86,lit(day?'#798596':'#20283d'));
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
    const box=(...args)=>prop('box',...args),light=(...args)=>prop('light',...args);
    function tower(x,z,h,w){
      prop('building',x,h/2-.4,z,w,h,w,theme===3?'#bfd1e5':'#5b578e');
      const col=random()<.5?left:right;
      for(let j=3;j<h;j+=4)if(random()<.75)light(x,j,z,w+.12,.5,w+.12,day?'#abc4d0':col);
      light(x+w/2,h/2,z,.35,h,.35,col);
    }
    for(let j=0;j<100;j++){
      const a=j*.062832,x=(240+305*cos(a))*t.scale,z=(190+255*sin(a))*t.scale;
      if(theme===0||theme===3)tower(x,z,25+random()*90,15+random()*18);
      else if(theme!==1||j>50)prop('peak',x,0,z,45+random()*38,30+random()*96,58,theme===4?'#d2eaff':theme===1?'#638f95':'#34555a');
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
        if(i%6===0){
          side(t.w+.06,2.9,.14,6,.14,'#354055');
          side(t.w-.85,5.85,.18,.18,2.1,day?'#fff6c4':d<0?left:right,light);
        }
        const angle=sin(t.at(i+6).angle-p.angle);
        if(i%3===0&&angle*d<-.23){
          side(t.w+.12,1.55,1.55,1.55,.14,'#202634');
          for(const sign of [-1,1]){
            const v=t.w-.08;
            light(p.x+p.nx*v*d,1.55+sign*.25,p.y+p.ny*v*d,.22,.55,.17,'#ffbc27');
          }
        }
        const r=t.w+5+random()*(theme===1?4:13),x=p.x+p.nx*d*r,z=p.y+p.ny*d*r;
        if(t.mask[Math.round(z)*t.stride+Math.round(x)])continue;
        if(theme===5&&i%16===0){
          side(t.w+1,5,.6,10,.6,'#3c3467');
          side(t.w+1,5,.26,10,.7,d<0?left:right,light);
          if(d===1)side(0,10,.4,.4,2*t.w+2,i%32?left:right,light);
          tower(x+14*p.nx*d,z+14*p.ny*d,18+random()*65,13);
        }else if(theme===6&&i%5===0&&i%100<55){
          for(let row=0;row<5;row++)side(t.w+4+row*1.25,.6+row*.8,14.95,1.45,1.3,row%2?left:right);
          side(t.w+7,6.7,15,.25,9,'#eef7ff');
          side(t.w+10,3.2,.36,7,.45,'#475368');
        }else if(theme===2||theme===4){
          const h=5+random()*10;
          box(x,h/3-.5,z,.46,h*.74,.46,'#433532');
          for(let j=0;j<3;j++)prop('pine',x,h*(.45+j*.19),z,2.2-j*.4,h*.52,2.2-j*.4,theme===4?'#cce7f7':['#143834','#1c493d','#2c5844'][j]);
        }else if(theme===1&&i%5===0){
          box(x,3,z,.38,7,.38,'#946448');
          for(let j=0;j<7;j++)box(x+cos(j*.9)*1.5,6.5,z+sin(j*.9)*1.5,3.9,.3,.85,'#398659',-j*.9);
        }else if(theme===3&&i%7===0||theme===0&&i%17===0){
          const v=t.w+16;
          const bx=p.x+p.nx*d*v,bz=p.y+p.ny*d*v;
          if(!t.path.some(q=>Math.hypot(q.x-bx,q.y-bz)<t.w+9))tower(bx,bz,12+random()*36,11);
        }
      }
    });
    const dummy=new T.Object3D();
    for(const [kind,items] of batches){
      const geo=kind==='pine'||kind==='peak'?new T.ConeGeometry(1,1,7):new T.BoxGeometry();
      const mat=kind==='light'?bright('white'):new T.MeshLambertMaterial();
      if(kind==='building'){
        mat.map=texture(256,(g,n)=>{
          g.fillStyle='#151b32';g.fillRect(0,0,n,n);
          for(let x=0;x<256;x+=24)for(let y=0;y<256;y+=12){
            g.fillStyle=day?random()<.5?'#587293':'#8ea8bb':random()<.4?'#ffefad':'#393448';
            g.fillRect(x,y,20,9);
          }
        });
      }
      if(kind==='peak'){
        const pos=geo.attributes.position;
        for(let i=0;i<pos.count;i++)if(pos.getY(i)>0)pos.setX(i,.42);
        geo.computeVertexNormals();
      }
      const group=new T.InstancedMesh(geo,mat,items.length);
      items.forEach(({x,y,z,w,h,l,color,angle},i)=>{
        dummy.position.set(x,y,z);dummy.scale.set(w,h,l);dummy.rotation.y=angle;dummy.updateMatrix();
        group.setMatrixAt(i,dummy.matrix);group.setColorAt(i,new T.Color(color));
      });
      scene.add(group);
    }
  }
  function vehicle(id){
    const model=new T.Group();scene.add(model);
    const paint=lit('#cee6fa',75),dark=lit('#11151c'),glass=lit('#16263c',110),rim=lit('#9dadb9'),red=bright('#ff1e34');
    const box=(x,y,z,w,h,l,m)=>mesh(model,new T.BoxGeometry(w,h,l),m,x,y,z);
    for(const mat of [paint,glass,rim]){
      mat.envMap=scene.userData.reflection;mat.combine=T.MixOperation;mat.reflectivity=mat===glass?.5:.28;
    }
    // Cross sections along the chassis, bevelled shoulders and raked glazing.
    function hull(rows,m){
      const pos=[],idx=[];
      rows.forEach(([z,w,b,h,r],i)=>{
        for(const [x,y] of [[-w*.94,b],[-w,h-.1],[-r,h],[r,h],[w,h-.1],[w*.94,b]])pos.push(x,y,z);
        if(i)for(let k=0;k<6;k++){
          const a=6*(i-1)+k,b=6*(i-1)+(k+1)%6;
          idx.push(a,b,a+6,b,b+6,a+6);
        }
      });
      for(const end of [0,6*(rows.length-1)])for(let j=1;j<5;j++)idx.push(end,end+j,end+j+1);
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
      m.side=T.DoubleSide;mesh(model,geo,m);
    }
    const wheels=[],wing=new T.Group();
    model.add(wing);
    if(id){
      const zonda=id===2,f80=id===3,w1=id===4,divo=id===5;
      const accent=lit(zonda?'#ffc352':f80?'#242532':w1?'#ff9a28':divo?'#00bbff':'#00e4cc',70);
      const lamp=bright('#c4faff');
      const bar=(a,b,w,h,m)=>{
        const u=new T.Vector3(...a),v=new T.Vector3(...b),p=u.clone().lerp(v,.5);
        const o=box(p.x,p.y,p.z,w,h,u.distanceTo(v),m);o.lookAt(v);return o;
      };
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
      hull([[-1.14,.56,.47,.65,.48],[-.49,.66,.54,1.01,.49],[-.13,.68,.56,1.17,.48],[.36,.64,.54,1.18,.46],[.92,.61,.59,1.01,.43],[1.69,.56,.71,.81,.5]],glass);
      if(id<=2||w1)hull([[-.22,.16,1.14,1.31,.1],[.28,.17,1.12,1.32,.1],[1.56,.24,.76,.91,.19]],dark);
      if(f80){
        box(0,1.17,.14,1.04,.06,.6,paint);
        box(0,.46,-2.206,1.81,.133,.04,dark);
      }
      if(divo){
        const grille=mesh(model,new T.CircleGeometry(.21,24),dark,0,.38,-2.21);
        grille.scale.y=1.24;
        bar([0,1.18,.26],[0,.88,2],.05,.15,accent);
      }
      box(0,.52,2.17,1.83,.45,.105,dark);
      if(!divo){
        box(0,.306,-2.209,zonda?.72:f80?1.32:.91,.164,.026,dark);
        for(let j=-3;j<=3;j++)box(j*.093,.31,-2.226,.018,.128,.023,rim);
      }
      box(0,.19,-2.04,1.83,.09,.45,dark);
      box(0,.22,1.99,1.93,.095,.51,dark);
      for(let j=-4;j<=4;j++)box(j*.19,.29,2.15,.027,.22,.24,dark).rotation.x=-.18;
      for(const d of [-1,1]){
        for(const z of [-1.34,1.35]){
          const lip=mesh(model,new T.TorusGeometry(.371,.036,6,20,PI),paint,d*.994,.35,z);
          lip.rotation.y=PI/2;
          const cover=mesh(model,new T.CylinderGeometry(.372,.372,.262,32,1,false,-PI/2,PI),paint,d*.866,.35,z);
          cover.rotation.z=PI/2;
          cover.rotation.x=-PI/2;
        }
        {
          bar([d*.64,.74,-.52],[d*1.02,.88,-.49],.047,.053,dark);
          box(d*1.02,.89,-.5,.17,.085,.16,paint);
          box(d*.94,.19,0,.14,.15,2.4,dark);
          bar([d*1,.23,-1],[d*1,.23,.97],.025,.034,accent);
          bar([d*.93,.25,-.15],[d*.99,.66,.92],.09,.23,dark);
          box(d*.62,.295,-2.204,.239,.113,.038,dark);
          if(zonda){
            for(const x of [.654,.788]){
              const l=disc(d*x,.459,-2.115,.061,lamp);
              l.rotation.x=PI+.39;
            }
          }else if(f80){
            box(d*.665,.469,-2.232,.42,.042,.022,lamp);
          }else if(divo){
            for(let j=0;j<4;j++)box(d*(.49+j*.083),.506,-2.22,.058,.041,.025,lamp);
          }else{
            bar([d*.63,.48,-2.12],[d*.83,.65,-1.66],.152,.064,dark);
            bar([d*.566,.516,-2.13],[d*.768,.674,-1.66],.029,.022,lamp);
            bar([d*.565,.516,-2.13],[d*.754,.516,-2.086],.044,.025,lamp);
          }
          if(id===1||w1)bar([d*.25,.493,-2.16],[d*.39,.748,-1.37],.132,.033,dark);
          bar([d*.65,.76,.09],[d*.83,.86,1.46],.095,.08,paint);
          for(let j=0;j<5;j++)box(d*.41,1.064-j*.043,.86+j*.144,.3,.034,.085,dark).rotation.x=.29;
        }
        if(divo){
          for(let j=0;j<8;j++){
            box(d*(.2+j*.09),.62+j*.009,2.24,.057,.07+.054*(j%2),.046,red).rotation.z=.35*d;
          }
          const arc=new T.CatmullRomCurve3([[.53,1.13,.22],[.77,.87,.93],[.99,.65,1.01],[1,.38,.76],[.99,.23,.02]].map(([x,y,z])=>new T.Vector3(x*d,y,z)));
          mesh(model,new T.TubeGeometry(arc,20,.029,6,false),accent);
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
          bar([d*.97,.27,-.63],[d*.94,.77,1.08],.08,.105,paint);
        }else if(zonda){
          for(const x of [.59,.785]){
            disc(d*x,.6,2.23,.093,rim);disc(d*x,.6,2.233,.079,red);disc(d*x,.6,2.236,.046,dark);
          }
          bar([d*.16,.857,1.53],[d*.16,.843,2.03],.052,.029,accent);
          bar([d*.13,.52,-2.1],[d*.13,.68,-1.12],.054,.034,accent);
        }else{
          for(let j=0;j<3;j++)bar([d*(.38+j*.175),.63,2.24],[d*(.535+j*.175),.69,2.24],.033,.047,red);
          bar([d*.39,.585,2.24],[d*.89,.63,2.24],.028,.023,red);
          box(d*.66,.42,2.235,.53,.025,.024,accent);
        }
        const post=box(d*.51,.92,1.95,.046,.4,.115,dark);wing.attach(post);
        const tip=box(d*.958,1.12,1.96,.027,.16,.38,accent);wing.attach(tip);
      }
      wing.attach(box(0,1.12,1.96,1.93,.07,.32,dark));
      wing.attach(box(0,1.13,2.12,1.92,.027,.028,accent));
      if(id===1)bar([0,1.24,.48],[0,.96,1.78],.046,.26,paint);
      for(const x of divo?[-.27,-.09,.09,.27]:zonda?[-.092,.092]:id===1?[0]:[-.123,.123])for(const y of zonda?[.499,.68]:[divo?.4:.53]){
        const rad=zonda||divo?.087:id===1?.148:.114;
        disc(x,y,2.25,rad,rim);disc(x,y,2.254,rad*.8,bright('#100f14'));
      }
      if(zonda)rim.color.set('#eaba63');
      const s=Circuit.specs[id];model.scale.set(s.width/2.12,1,s.length/4.52);
    }else{
    hull([[-2.2,.89,.23,.57,.78],[-1.39,.99,.2,.77,.78],[.55,.98,.18,.86,.8],[1.39,1,.2,.91,.83],[2.17,.97,.26,.85,.89]],paint);
    hull([[-1.14,.83,.68,.8,.76],[-.32,.78,.73,1.21,.66],[.57,.77,.74,1.22,.67],[1.54,.86,.78,.87,.76]],glass);
    box(0,1.22,.12,1.39,.045,.92,paint);
    for(let j=0;j<6;j++)box(0,1.19-j*.054,.68+j*.15,1.37+j*.034,.036,.119,dark);
    box(0,.59,2.17,1.9,.41,.08,dark);
    box(0,.32,2.16,1.77,.19,.11,dark);
    box(0,.86,2.11,1.92,.055,.19,paint);
    box(0,.59,2.222,.38,.12,.02,bright('#fff2ce'));
    const plate=texture(128,(g,n)=>{
      g.fillStyle='#eee6c0';g.fillRect(0,0,n,n);g.fillStyle='#111527';g.font='bold 38px monospace';g.fillText('EB-07',7,82);
    });
    mesh(model,new T.PlaneGeometry(.39,.122),new T.MeshBasicMaterial({map:plate}),0,.59,2.235);
    for(const d of [-1,1]){
      const pillar=box(d*.756,1.02,1.05,.105,.095,1.1,paint);pillar.rotation.x=.34;
      box(d*.96,.88,-.59,.23,.105,.16,dark);
      box(d*.96,.25,0,.08,.17,2.4,dark);
      box(d*.63,.57,-2.21,.43,.105,.04,bright('#e3fcff'));
      for(let i=0;i<8;i++)box(d*(.33+i*.076),.63,2.22,.063,.15,.026,i===7?bright('#ffac33'):red);
      box(d*.61,.31,2.24,.25,.08,.05,rim);
      box(d*.61,.31,2.27,.21,.05,.01,dark);
    }
    }
    for(const d of [-1,1]){
      for(const z of [-1.34,1.35]){
        const tyre=mesh(model,new T.CylinderGeometry(.35,.35,.26,20),dark,d*.91,.35,z);
        tyre.rotation.z=PI/2;
        const wheel=mesh(model,new T.CylinderGeometry(.235,.235,.025,16),rim,d*1.045,.35,z);
        wheel.rotation.z=PI/2;
        const face=texture(96,(g,n)=>{
          g.fillStyle='#172331';g.fillRect(0,0,n,n);
          g.translate(48,48);g.fillStyle=id===2?'#ffcd64':'#bdd0de';
          for(let k=0;k<10;k++){g.rotate(PI/5);g.fillRect(-3,0,6,48)}
          g.beginPath();g.arc(0,0,12,0,7);g.fill();
        });
        const hub=mesh(model,new T.CircleGeometry(.212,20),new T.MeshBasicMaterial({map:face,side:T.DoubleSide}),d*1.061,.35,z);
        hub.rotation.y=d*PI/2;wheels.push(hub);
      }
    }
    const shadow=texture(64,(g)=>{
      const a=g.createRadialGradient(32,32,8,32,32,32);a.addColorStop(0,'#000e');a.addColorStop(1,'#0000');
      g.fillStyle=a;g.fillRect(0,0,64,64);
    });
    mesh(model,new T.PlaneGeometry(3.9,6.7),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),0,.055,0).rotation.x=-PI/2;
    return {model,paint,red,wheels,wing};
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
        const {model,paint,red,wheels,wing}=cache[key]||(cache[key]=vehicle(car.model));
        if(car.model&&car.model!==2){
          const lift=Circuit.clamp((car.v-17)/20,0,1);
          wing.position.y=-.27+.27*lift;
          wing.position.z=car.model===4?.29*lift:0;
        }
        model.visible=true;model.position.set(car.x,0,car.y);
        model.rotation.set(0,-car.angle-PI/2,-car.turn*.035,'YXZ');
        paint.color.set(i?car.color:car.paint||Circuit.specs[car.model].color);red.color.set(car.gas<0?'#ffb996':'#ff112f');
        for(const wheel of wheels)wheel.rotation.z=-Math.sign(wheel.position.x)*car.peak*t.step/.35;
      });
      const a=c.angle-.09*c.turn,dx=cos(a),dy=sin(a);
      camera.position.set(c.x-6.65*dx,2.72,c.y-6.65*dy);
      camera.lookAt(c.x+10*dx,.54,c.y+10*dy);
      if(orbit){
        camera.position.set(sin(orbit.a)*orbit.r,.75+orbit.r*.28,cos(orbit.a)*orbit.r);
        camera.lookAt(0,.61,0);
      }
      scene.userData.sky.position.copy(camera.position);
      renderer.render(scene,camera);
      return true;
    }catch(e){console.warn('3D unavailable',e.message);failed=true;hide();return false}
  }
  return {render,hide};
})();
