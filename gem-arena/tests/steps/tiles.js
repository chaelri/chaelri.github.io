// Takes the one still picture a map tile shows and writes it to assets/maps/<id>.webp. Run it again after changing how a map looks.
//   node tests/play.mjs tests/steps/tiles.js --url '?mute&dev&map=bay'
const{writeFileSync,mkdirSync}=process.getBuiltinModule('fs'),{join}=process.getBuiltinModule('path');
await start('sword','BR.auto=false');await wait(500);
const r=JSON.parse(await evalJS(`(()=>{const W=528,H=300,cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');c.imageSmoothingQuality='high';G.paused=true;
  P.x=P.z=0;for(const o of scene.children)if(!o.isLight&&o!==BRM.g&&o!==ENV.world&&o!==ENV.sky&&o!==camera&&!Object.values(ENV).includes(o))o.visible=false;BRM.curtain.visible=false;
  const o=renderer.domElement;camera.fov=36;camera.far=700;camera.updateProjectionMatrix();BRU.uBrH.value.z=0;BRU.uBrS.value.z=999;for(const r of BR_ROOMS){r.fade.value=0;if(r.roof)r.roof.visible=true}
  sun.shadow.camera.left=sun.shadow.camera.bottom=-34;sun.shadow.camera.right=sun.shadow.camera.top=34;sun.shadow.camera.far=160;sun.shadow.camera.updateProjectionMatrix();sun.target.position.set(0,0,0);sun.position.copy(SUN_OFF);sun.target.updateMatrixWorld();renderer.shadowMap.needsUpdate=true;
  /* angle, how far, how high, what height it looks at */
  const[a,d,y,l]={court:[.5,20,7.6,2.7],forest:[.5,24,9.5,3.6],bay:[.62,27,9.5,4.4],sands:[.62,30,10.5,5],fair:[.04,24.5,8.2,4.2]}[BR_MAP.id];
  camera.position.set(Math.sin(a)*d,y,Math.cos(a)*d);camera.lookAt(0,l,0);camera.updateMatrixWorld();composer.render();const h=o.height*.94,w=h*W/H;c.drawImage(o,(o.width-w)/2,(o.height-h)/2,w,h,0,0,W,H);
  return JSON.stringify([BR_MAP.id,cv.toDataURL('image/webp',.82)])})()`));
const dir=join(process.argv[1],'..','..','assets','maps');mkdirSync(dir,{recursive:true});const b=Buffer.from(r[1].split(',')[1],'base64');writeFileSync(join(dir,r[0]+'.webp'),b);console.log(r[0],Math.round(b.length/1024)+' kB');if(errors.length)console.log('ERRORS',errors.slice(0,3));
