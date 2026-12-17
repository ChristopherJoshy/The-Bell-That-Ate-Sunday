import * as T from 'three'

// Reflect only the strip immediately above the canal. Reuse the current
// frame, including animated actors and lanterns, without a second scene pass.
export function canal(scene:T.Scene,width:number){
  const size=new T.Vector2()
  let reflection=new T.FramebufferTexture(1,1)
  const uniforms={
    reflection:{value:reflection},
    size:{value:size},
    line:{value:0},
    seconds:{value:0},
    impact:{value:new T.Vector2(-100,0)},
  }
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xy;
        gl_Position=projectionMatrix*viewMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec2 world;
      uniform sampler2D reflection;
      uniform float seconds,line;
      uniform vec2 size, impact;
      void main(){
        float x=world.x,t=seconds;
        float d=(line-gl_FragCoord.y)*12./size.y;
        float wave=sin(x*2.7+t*1.8)+.52*sin(x*6.2-t*1.73);
        float edge=d+wave*.024;
        if(edge<0.)discard;
        float crest=sin(d*63.+wave*1.9+t*2.6)+.5*sin(d*131.+x*4.+t*3.);
        float age=clamp(t-impact.y,0.,2.);
        float ring=abs(x-impact.x)-age*4.+d*1.4;
        float wake=exp(-ring*ring*6.)*(1.-age*.5);
        vec2 uv=vec2(gl_FragCoord.x/size.x,d*.37);
        uv+=vec2(.011*crest,.023*wave+.012*crest)*(d+.2+wake);
        vec3 mirror=texture2D(reflection,clamp(uv,.001,.999)).rgb;
        vec3 water=mix(mirror*vec3(.44,.81,.95),vec3(.022,.095,.16),.18+.52*d);
        float glitter=pow(max(crest/1.5,0.),8.)*smoothstep(-1.4,1.4,wave);
        water+=vec3(.39,.91,1.)*(.36*exp(-edge*22.)+.55*glitter+wake*.38);
        gl_FragColor=vec4(water,.95);
      }
    `,
  })
  const sheet=new T.Mesh(new T.PlaneGeometry(width,2.6),material)
  sheet.position.set(width/2,-3.24,1.05)
  sheet.renderOrder=2
  scene.add(sheet)
  const start=new T.Vector2()
  sheet.onBeforeRender=(renderer,_scene,camera)=>{
    renderer.getDrawingBufferSize(size)
    const line=(4-camera.position.y)*size.y/12
    uniforms.line.value=line
    if(line<=0)return
    const h=Math.ceil(size.y*.225)
    if(size.x!==reflection.image.width||h!==reflection.image.height){
      reflection.dispose()
      reflection=new T.FramebufferTexture(size.x,h)
      reflection.minFilter=reflection.magFilter=T.LinearFilter
      uniforms.reflection.value=reflection
    }
    renderer.copyFramebufferToTexture(reflection,start.set(0,Math.floor(line)))
  }
  let above=true
  return {
    update(t:number,player:{x:number,y:number},cy:number){
      sheet.visible=cy<4
      uniforms.seconds.value=t
      if(above&&player.y<-1.8)uniforms.impact.value.set(player.x,t)
      above=player.y>=-1.8
    },
    dispose(){
      reflection.dispose()
      material.dispose()
      sheet.geometry.dispose()
    }
  }
}
