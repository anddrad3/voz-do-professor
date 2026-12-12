// Local WebGL refraction + merging wakes. The original image remains the fallback/layout anchor.
const vertex = `attribute vec2 position; varying vec2 uv; void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
const fragment = `precision mediump float;
varying vec2 uv; uniform sampler2D photo; uniform vec2 size; uniform vec2 crop;
uniform vec4 drops[12]; uniform float time;
void main(){
 vec2 pixel=vec2(uv.x,1.-uv.y)*size; float field=0.; vec2 bend=vec2(0.);
 for(int i=0;i<12;i++){
   vec4 d=drops[i]; vec2 delta=pixel-d.xy; float dist=length(delta);
   float radius=(38.+d.w*26.)*d.z;
   float wave=sin(dist*.055-time*5.+float(i))*.12;
   float blob=exp(-dot(delta,delta)/max(radius*radius,1.))*d.z;
   field+=blob*(1.+wave);
   bend+=normalize(delta+vec2(.01))*sin(dist*.06-time*6.)*blob*8.;
 }
 float ripple=sin(pixel.x*.033+time*1.8)*sin(pixel.y*.027-time*2.1)*.12;
 float reveal=smoothstep(.52,.65,field*(1.+ripple));
 vec2 sampleUV=(uv-.5)*crop+.5+vec2(bend.x,-bend.y)/size*crop;
 vec4 image=texture2D(photo,clamp(sampleUV,vec2(.001),vec2(.999)));
 gl_FragColor=vec4(image.rgb,1.-reveal);
}`;

export function createLiquidSurface(surface, onDone) {
  const image = surface.querySelector(':scope > img');
  if (!image?.complete || !image.naturalWidth) return null;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
  });
  if (!gl) return null;
  let program,
    buffer,
    texture,
    frame = 0,
    disposed = false,
    last = 0;
  const shaders = [],
    drops = [],
    uniforms = {};
  function destroy() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    surface.classList.remove('liquid-active');
    canvas.remove();
    if (texture) gl.deleteTexture(texture);
    if (buffer) gl.deleteBuffer(buffer);
    if (program) gl.deleteProgram(program);
    shaders.forEach((shader) => gl.deleteShader(shader));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    onDone?.();
  }
  try {
    program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Shader unavailable');
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('WebGL unavailable');
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const pos = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const name of ['size', 'crop', 'drops[0]', 'time'])
      uniforms[name] = gl.getUniformLocation(program, name);
    canvas.className = 'liquid-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('webglcontextlost', destroy, { once: true });
    surface.append(canvas);
  } catch {
    destroy();
    return null;
  }
  function draw(now) {
    if (disposed) return;
    if (
      !surface.isConnected ||
      document.hidden ||
      surface.classList.contains('reveal-open') ||
      now - last > 1400
    ) {
      destroy();
      return;
    }
    const width = image.clientWidth,
      height = image.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5, 1200 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const imageRatio = image.naturalWidth / image.naturalHeight,
      boxRatio = width / height;
    gl.uniform2f(uniforms.size, width, height);
    gl.uniform2f(
      uniforms.crop,
      Math.min(1, boxRatio / imageRatio),
      Math.min(1, imageRatio / boxRatio),
    );
    gl.uniform1f(uniforms.time, now / 1000);
    const values = new Float32Array(48);
    drops.forEach((d, i) =>
      values.set([d.x, d.y, Math.max(0, 1 - (now - d.at) / 1350), d.speed], i * 4),
    );
    gl.uniform4fv(uniforms['drops[0]'], values);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    surface.classList.add('liquid-active');
    frame = requestAnimationFrame(draw);
  }
  return {
    surface,
    destroy,
    move(x, y) {
      if (disposed) return;
      const now = performance.now(),
        previous = drops.at(-1);
      last = now;
      if (!previous || now - previous.at > 35) {
        const speed = previous
          ? Math.min(2, Math.hypot(x - previous.x, y - previous.y) / Math.max(1, now - previous.at))
          : 0.5;
        drops.push({ x, y, at: now, speed });
        if (drops.length > 12) drops.shift();
      }
      if (!frame) frame = requestAnimationFrame(draw);
    },
  };
}
