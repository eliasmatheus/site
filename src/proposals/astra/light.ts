import { forms } from './forms';

const vertex = `#version 300 es
precision highp float;
in vec4 building,type,feather;
uniform vec4 view;
uniform vec2 scale;
out vec3 tint;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main() {
 float id=float(gl_VertexID);
 float r=fract(id*.618034),s=fract(id*.414214),w=fract(id*.754877);
 float p=view.x;
 float a=smoothstep(0.,1.,p);
 float b=smoothstep(1.+.34*r,1.65+.34*r,p);
 float c=smoothstep(2.+.3*s,2.69+.3*s,p);
 vec4 point=building;
 point.y+=(floor((point.y+1.24)*2.)-3.)*.28*a;
 point.xz*=1.+a*.24;
 point.y-=.27;
 point.xz=turn(-.65-.65*a)*point.xz;
 point.yz=turn(.30+.13*a)*point.yz;
 point.xyz*=.73-.21*a;
 point=mix(mix(point,type,b),feather,c);
 float fly=4.*(b*(1.-b)+c*(1.-c));
 point.xz=turn(fly*3.8+view.y+view.w*.12)*point.xz;
 point.xy+=fly*vec2(sin(r*6.28),cos(r*6.28))*(.35+s*1.56);
 point.z+=fly*(w-.5)*4.;
 point.yz=turn(view.z)*point.yz;
 float drop=smoothstep(2.16,3.,p)*step(.0664,r);
 point.y-=drop*(4.+w*3.);
 point.x+=drop*sin(s*36.)*2.;
 float depth=7./(7.-point.z);
 gl_Position=vec4(point.xy*scale*depth,-point.z*.13,1.);
 gl_PointSize=clamp(scale.y*4.,1.,2.)*(1.12+s*1.34+c*1.1)*depth;
 vec3 color=mix(vec3(.68,.87,1.),vec3(1.,.53,.25),max(c,step(.979,w)));
 tint=color*point.w*(.8+.17*point.z)*(1.-fly*.51);
}`;
const fragment = `#version 300 es
precision mediump float;
in vec3 tint;
out vec4 color;
void main(){
 float d=length(gl_PointCoord-.5);
 color=vec4(tint,(1.-smoothstep(.19,.5,d))*.86);
}`;
export function light(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl) return;
  const count = innerWidth < 700 ? 88000 : 185000;
  const program = gl.createProgram();
  if (!program) return;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  for (const [key, data] of Object.entries(forms(count))) {
    const slot = gl.getAttribLocation(program, key);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 0, 0);
  }
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const view = gl.getUniformLocation(program, 'view'),
    scale = gl.getUniformLocation(program, 'scale');
  const size = () => {
    const ratio = Math.min(devicePixelRatio, 1.6);
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    gl.viewport(0, 0, canvas.width, canvas.height);
    const unit = Math.min(canvas.width, canvas.height) * 0.47;
    gl.uniform2f(scale, unit / canvas.width, unit / canvas.height);
  };
  size();
  window.addEventListener('resize', size);
  return (progress: number, x: number, y: number, time: number) => {
    gl.uniform4f(view, progress, x, y, Math.sin(time * 0.00042));
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, count);
  };
}
