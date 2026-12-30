// One reusable canvas for the suite header. Frames are scheduled only while the view moves.
function createHero() {
  const canvas = document.createElement('canvas')
  canvas.width = 1120
  canvas.height = 448
  canvas.setAttribute('aria-hidden', 'true')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' })
  const fallback = document.createElement('canvas')
  fallback.width = canvas.width
  fallback.height = canvas.height
  const ctx = fallback.getContext('2d')
  const art = document.createElement('div')
  art.className = 'stackArt'
  art.setAttribute('aria-hidden', 'true')
  art.append(fallback)

  // 3D glass plates with a bevel, etched grid and a moving strip of reflected light.
  function renderer() {
    const program = gl.createProgram()
    function compile(type, source) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
      gl.deleteShader(shader)
    }
    compile(gl.VERTEX_SHADER, `
      attribute vec2 corner;
      uniform vec4 pose;
      uniform vec2 tilt;
      varying vec2 uv;
      void main(){
        uv=corner;
        vec2 p=corner*pose.z;
        float depth=p.x*sin(tilt.x);
        p.x*=cos(tilt.x);
        p.y=p.y*cos(tilt.y)-depth*sin(tilt.y);
        float c=cos(pose.w),s=sin(pose.w);
        p=mat2(c,s,-s,c)*p;
        float w=1.+depth/620.;
        gl_Position=vec4((p+pose.xy*w)/vec2(280.,112.),0.,w);
      }`)
    compile(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 uv;
      uniform float layer, shine;
      float line(vec2 p,vec2 a,vec2 b){
        vec2 v=b-a;
        return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
      }
      void main(){
        vec2 p=uv;
        vec2 q=abs(p)-.79;
        float edge=.19-length(max(q,0.))-min(max(q.x,q.y),0.);
        if(edge<0.) discard;
        float front=step(8.5,layer);
        float gold=max(front,1.-step(.5,mod(layer+1.,3.)));
        float u=p.x+.48*p.y+.28*sin(layer*2.1)+shine;
        float glint=exp(-5.*abs(u-.28))+.48*exp(-14.*abs(u+.74));
        float top=.5+.5*p.y;
        vec3 base=mix(vec3(.075,.08,.088),vec3(.51,.535,.55),top*top);
        vec3 amber=mix(vec3(.56,.19,.018),vec3(1.,.73,.24),top*.82+.16*p.x+.1);
        vec3 color=mix(base,amber,gold);
        color+=glint*mix(vec3(.44),vec3(.48,.31,.12),gold);
        color+=.09*exp(-14.*abs(edge-.105));
        color*=.83+.17*smoothstep(0.,.31,edge);
        vec2 grid=abs(fract(p*4.+.5)-.5);
        color+=.052*(1.-smoothstep(.0,.032,min(grid.x,grid.y)));
        if(edge<.065){
          float light=.5+.5*sin(atan(p.y,p.x)*4.+layer+.6*shine);
          color=mix(vec3(.13),mix(vec3(1.),vec3(1.,.73,.37),gold),light*.77+.22);
          color+=.32*cos(edge*107.);
        }
        color+=.42*exp(-220.*abs(edge-.076));
        if(front>.5){
          vec2 a=vec2(abs(p.x),p.y);
          float shield=max(max(a.x-.43,a.y+.37*a.x-.55),
            max(-a.y-.58+.5*a.x,-a.y-.98+1.85*a.x));
          float check=min(line(p,vec2(-.225,.04),vec2(-.056,-.12)),
            line(p,vec2(-.056,-.12),vec2(.24,.206)));
          color=mix(color,vec3(.095,.064,.029),1.-smoothstep(-.008,.008,shield));
          color=mix(color,vec3(1.,.78,.39),1.-smoothstep(.051,.064,check));
          color+=.45*(1.-smoothstep(.018,.032,length(abs(p)-.756)));
        }
        gl_FragColor=vec4(color,mix(.86,1.,front));
      }`)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW)
    const pos = gl.getAttribLocation(program, 'corner')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const uniform = key => gl.getUniformLocation(program, key)
    const pose = uniform('pose'), tilt = uniform('tilt'), layer = uniform('layer'), shine = uniform('shine')
    return (x, y, size, angle, i, move) => {
      gl.uniform4f(pose, x, y, size, angle)
      gl.uniform2f(tilt, .64 + move*.25, .27 + .15*Math.sin(i*.65))
      gl.uniform1f(layer, i)
      gl.uniform1f(shine, move)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }

  function drawFlat(x, y, size, angle, i) {
    ctx.save()
    ctx.translate(560+2*x, 224-2*y)
    ctx.rotate(-angle)
    ctx.scale(size*1.6, size*1.94)
    const warm = i === 9 || i%3 === 2
    const sheen = ctx.createLinearGradient(-1,-1,1,1)
    const tones = warm ? ['#fff1bd','#ffa325','#ffd97e','#d56a0a'] : ['#ebedef','#373839','#87888b','#191a1d']
    tones.forEach((color,j) => sheen.addColorStop(j/3,color))
    ctx.beginPath()
    ctx.roundRect(-.97,-.97,1.94,1.94,.2)
    ctx.fillStyle = sheen
    ctx.fill()
    ctx.lineWidth = .04
    ctx.strokeStyle = warm ? '#ffe1a6' : '#babbbc'
    ctx.stroke()
    if (i === 9) {
      ctx.fillStyle = '#21180d'
      ctx.fill(new Path2D('M0 -.57L.44 -.4V0Q.43 .36 0 .59Q-.43 .36 -.44 0V-.4Z'))
      ctx.lineWidth = .12
      ctx.stroke(new Path2D('M-.24 -.04L-.06 .12L.24 -.2'))
    }
    ctx.restore()
  }
  let paint, frame = 0, pointer = 0, progress = 0
  function setup() {
    paint = null
    if (gl && !gl.isContextLost()) {
      try { paint = renderer() } catch { /* use 2D when shaders are unsupported */ }
    }
    art.dataset.renderer = paint ? "webgl" : "2d"
    art.replaceChildren(paint ? canvas : fallback)
    queue()
  }
  function draw() {
    frame = 0
    if (!art.isConnected || !art.offsetWidth) return
    const scroll = reduced.matches ? 0 : Math.min(1, Math.max(0, scrollY/280))
    const target = reduced.matches ? 0 : pointer
    progress += (target-progress)*.16
    if (paint) gl.clear(gl.COLOR_BUFFER_BIT)
    else ctx.clearRect(0,0,1120,448)
    for (let i=0; i<10; i++) {
      const t = i/9
      const x = (t-.5)*(345-90*scroll) + progress*16*(t-.5)
      const y = 14*Math.sin(5*t-.7) + scroll*(t-.5)*42
      const size = 59 + t*20
      const angle = .68-1.03*t + scroll*.55 + progress*.1
      ;(paint || drawFlat)(x,y,size,angle,i,progress*.5+scroll)
    }
    if (Math.abs(progress-target)>.002) queue()
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setup() })
  canvas.addEventListener('webglcontextrestored', setup)
  addEventListener('scroll', queue, {passive:true})
  addEventListener('resize', queue)
  reduced.addEventListener('change', queue)
  art.addEventListener('pointermove', e => {
    if (reduced.matches || e.pointerType === 'touch') return
    const rect = art.getBoundingClientRect()
    pointer = 2*(e.clientX-rect.left)/rect.width-1
    queue()
  })
  art.addEventListener('pointerleave', () => { pointer=0; queue() })
  setup()
  return container => { container.append(art); queue() }
}
