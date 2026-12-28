import{c as Xe}from"./chunk-O46D2WFJ.js";import{c as Z,g as Ke,k as Je}from"./chunk-Z26TBTTV.js";import{b as k,m as $e,q as Ze}from"./chunk-75SZME3L.js";import{g as he,n as J,o as He,p as ge,q as je,u as ye}from"./chunk-F45W5PV2.js";import{B as We,C as ze,I as O,K as Ne,L,O as qe,P as Qe,T as Ye,a as h,b as v,e as D,f as ce,i as Le,m as de,p as xe,q as Ve,s as I,t as K,x as $}from"./chunk-2H62HJBV.js";var ee;function er(t){return ee!==void 0||(ee=(()=>{let e={stencil:!0,failIfMajorPerformanceCaveat:t??Z.defaultOptions.failIfMajorPerformanceCaveat};try{if(!L.get().getWebGLRenderingContext())return!1;let o=L.get().createCanvas().getContext("webgl",e),a=!!o?.getContextAttributes()?.stencil;if(o){let i=o.getExtension("WEBGL_lose_context");i&&i.loseContext()}return o=null,a}catch{return!1}})()),ee}var re;async function rr(t={}){return re!==void 0||(re=await(async()=>{let e=L.get().getNavigator().gpu;if(!e)return!1;try{return await(await e.requestAdapter(t)).requestDevice(),!0}catch{return!1}})()),re}var tr=["webgl","webgpu","canvas"];async function or(t){let e=[];t.preference?Array.isArray(t.preference)?e=t.preference.slice():(e.push(t.preference),tr.forEach(i=>{i!==t.preference&&e.push(i)})):e=tr.slice();let r,o={};for(let i=0;i<e.length;i++){let n=e[i];if(n==="webgpu"&&await rr()){let{WebGPURenderer:s}=await import("./WebGPURenderer-RZTAFMAW.js");r=s,o={...t,...t.webgpu};break}else if(n==="webgl"&&er(t.failIfMajorPerformanceCaveat??Z.defaultOptions.failIfMajorPerformanceCaveat)){let{WebGLRenderer:s}=await import("./WebGLRenderer-VKFP5HP2.js");r=s,o={...t,...t.webgl};break}else if(n==="canvas"){let{CanvasRenderer:s}=await import("./CanvasRenderer-HTR3KYDS.js");r=s,o={...t,...t.canvasOptions};break}}if(delete o.webgpu,delete o.webgl,delete o.canvasOptions,!r)throw new Error("No available renderer for the current environment");let a=new r;return await a.init(o),a}var V=class{static init(e){Object.defineProperty(this,"resizeTo",{configurable:!0,set(r){globalThis.removeEventListener("resize",this.queueResize),this._resizeTo=r,r&&(globalThis.addEventListener("resize",this.queueResize),this.resize())},get(){return this._resizeTo}}),this.queueResize=()=>{this._resizeTo&&(this._cancelResize(),this._resizeId=requestAnimationFrame(()=>this.resize()))},this._cancelResize=()=>{this._resizeId&&(cancelAnimationFrame(this._resizeId),this._resizeId=null)},this.resize=()=>{if(!this._resizeTo)return;this._cancelResize();let r,o;if(this._resizeTo===globalThis.window)r=globalThis.innerWidth,o=globalThis.innerHeight;else{let{clientWidth:a,clientHeight:i}=this._resizeTo;r=a,o=i}this.renderer.resize(r,o),this.render()},this._resizeId=null,this._resizeTo=null,this.resizeTo=e.resizeTo||null}static destroy(){globalThis.removeEventListener("resize",this.queueResize),this._cancelResize(),this._cancelResize=null,this.queueResize=null,this.resizeTo=null,this.resize=null}};V.extension=h.Application;var W=class{static init(e){e=Object.assign({autoStart:!0,sharedTicker:!1},e),Object.defineProperty(this,"ticker",{configurable:!0,set(r){this._ticker&&this._ticker.remove(this.render,this),this._ticker=r,r&&r.add(this.render,this,He.LOW)},get(){return this._ticker}}),this.stop=()=>{this._ticker.stop()},this.start=()=>{this._ticker.start()},this._ticker=null,this.ticker=e.sharedTicker?ge.shared:new ge,e.autoStart&&this.start()}static destroy(){if(this._ticker){let e=this._ticker;this.ticker=null,e.destroy()}}};W.extension=h.Application;v.add(V);v.add(W);var ar=class ve{constructor(...e){this.stage=new J,e[0]!==void 0&&xe(de,"Application constructor options are deprecated, please use Application.init() instead.")}async init(e){e={...e},this.stage||(this.stage=new J),this.renderer=await or(e),ve._plugins.forEach(r=>{r.init.call(this,e)})}render(){this.renderer.render({container:this.stage})}get canvas(){return this.renderer.canvas}get view(){return xe(de,"Application.view is deprecated, please use Application.canvas instead."),this.renderer.canvas}get screen(){return this.renderer.screen}get domContainerRoot(){return this.renderer.renderPipes.dom?.domElement}destroy(e=!1,r=!1){let o=ve._plugins.slice(0);o.reverse(),o.forEach(a=>{a.destroy.call(this)}),this.stage.destroy(r),this.stage=null,this.renderer.destroy(e),this.renderer=null}};ar._plugins=[];var ir=ar;v.handleByList(h.Application,ir._plugins);v.add(Ke);var nr=class sr{constructor(e){let r=sr.defaultOptions,o=e instanceof O,a=o?r:e??r;this.texture=o?e:a.texture??r.texture,this.anchorX=a.anchorX??r.anchorX,this.anchorY=a.anchorY??r.anchorY,this.x=a.x??r.x,this.y=a.y??r.y,this.scaleX=a.scaleX??r.scaleX,this.scaleY=a.scaleY??r.scaleY,this.rotation=a.rotation??r.rotation,this.tint=a.tint??r.tint,this.alpha=a.alpha??r.alpha}get alpha(){return this._alpha}set alpha(e){this._alpha=Math.min(Math.max(e,0),1),this._updateColor()}get tint(){return he(this._tint)}set tint(e){this._tint=typeof e=="number"?he(e):K.shared.setValue(e??16777215).toBgrNumber(),this._updateColor()}_updateColor(){this.color=this._tint+((this._alpha*255|0)<<24)}};nr.defaultOptions={anchorX:0,anchorY:0,x:0,y:0,scaleX:1,scaleY:1,rotation:0,tint:16777215,alpha:1};var Dr=nr;var Se={vertex:{attributeName:"aVertex",format:"float32x2",code:`
            const texture = p.texture;
            const sx = p.scaleX;
            const sy = p.scaleY;
            const ax = p.anchorX;
            const ay = p.anchorY;
            const trim = texture.trim;
            const orig = texture.orig;

            if (trim)
            {
                w1 = trim.x - (ax * orig.width);
                w0 = w1 + trim.width;

                h1 = trim.y - (ay * orig.height);
                h0 = h1 + trim.height;
            }
            else
            {
                w1 = -ax * (orig.width);
                w0 = w1 + orig.width;

                h1 = -ay * (orig.height);
                h0 = h1 + orig.height;
            }

            f32v[offset] = w1 * sx;
            f32v[offset + 1] = h1 * sy;

            f32v[offset + stride] = w0 * sx;
            f32v[offset + stride + 1] = h1 * sy;

            f32v[offset + (stride * 2)] = w0 * sx;
            f32v[offset + (stride * 2) + 1] = h0 * sy;

            f32v[offset + (stride * 3)] = w1 * sx;
            f32v[offset + (stride * 3) + 1] = h0 * sy;
        `,dynamic:!1},position:{attributeName:"aPosition",format:"float32x2",code:`
            var x = p.x;
            var y = p.y;

            f32v[offset] = x;
            f32v[offset + 1] = y;

            f32v[offset + stride] = x;
            f32v[offset + stride + 1] = y;

            f32v[offset + (stride * 2)] = x;
            f32v[offset + (stride * 2) + 1] = y;

            f32v[offset + (stride * 3)] = x;
            f32v[offset + (stride * 3) + 1] = y;
        `,dynamic:!0},rotation:{attributeName:"aRotation",format:"float32",code:`
            var rotation = p.rotation;

            f32v[offset] = rotation;
            f32v[offset + stride] = rotation;
            f32v[offset + (stride * 2)] = rotation;
            f32v[offset + (stride * 3)] = rotation;
        `,dynamic:!1},uvs:{attributeName:"aUV",format:"float32x2",code:`
            var uvs = p.texture.uvs;

            f32v[offset] = uvs.x0;
            f32v[offset + 1] = uvs.y0;

            f32v[offset + stride] = uvs.x1;
            f32v[offset + stride + 1] = uvs.y1;

            f32v[offset + (stride * 2)] = uvs.x2;
            f32v[offset + (stride * 2) + 1] = uvs.y2;

            f32v[offset + (stride * 3)] = uvs.x3;
            f32v[offset + (stride * 3) + 1] = uvs.y3;
        `,dynamic:!1},color:{attributeName:"aColor",format:"unorm8x4",code:`
            const c = p.color;

            u32v[offset] = c;
            u32v[offset + stride] = c;
            u32v[offset + (stride * 2)] = c;
            u32v[offset + (stride * 3)] = c;
        `,dynamic:!1}};function be(t,e=null){let r=t*6;if(r>65535?e||(e=new Uint32Array(r)):e||(e=new Uint16Array(r)),e.length!==r)throw new Error(`Out buffer length is incorrect, got ${e.length} and expected ${r}`);for(let o=0,a=0;o<r;o+=6,a+=4)e[o+0]=a+0,e[o+1]=a+1,e[o+2]=a+2,e[o+3]=a+0,e[o+4]=a+2,e[o+5]=a+3;return e}function fr(t){return{dynamicUpdate:pr(t,!0),staticUpdate:pr(t,!1)}}function pr(t,e){let r=[];r.push(`

        var index = 0;

        for (let i = 0; i < ps.length; ++i)
        {
            const p = ps[i];

            `);let o=0;for(let i in t){let n=t[i];if(e!==n.dynamic)continue;r.push(`offset = index + ${o}`),r.push(n.code);let s=I(n.format);o+=s.stride/4}r.push(`
            index += stride * 4;
        }
    `),r.unshift(`
        var stride = ${o};
        var offset = 0, w0 = 0, w1 = 0, h0 = 0, h1 = 0;
    `);let a=r.join(`
`);return new Function("ps","f32v","u32v",a)}var te=class{constructor(e){this._size=0,this._generateParticleUpdateCache={};let r=this._size=e.size??1e3,o=e.properties,a=0,i=0;for(let m in o){let l=o[m],c=I(l.format);l.dynamic?i+=c.stride:a+=c.stride}this._dynamicStride=i/4,this._staticStride=a/4,this.staticAttributeBuffer=new k(r*4*a),this.dynamicAttributeBuffer=new k(r*4*i),this.indexBuffer=be(r);let n=new Ne,s=0,p=0;this._staticBuffer=new ce({data:new Float32Array(1),label:"static-particle-buffer",shrinkToFit:!1,usage:D.VERTEX|D.COPY_DST}),this._dynamicBuffer=new ce({data:new Float32Array(1),label:"dynamic-particle-buffer",shrinkToFit:!1,usage:D.VERTEX|D.COPY_DST});for(let m in o){let l=o[m],c=I(l.format);l.dynamic?(n.addAttribute(l.attributeName,{buffer:this._dynamicBuffer,stride:this._dynamicStride*4,offset:s*4,format:l.format}),s+=c.size):(n.addAttribute(l.attributeName,{buffer:this._staticBuffer,stride:this._staticStride*4,offset:p*4,format:l.format}),p+=c.size)}n.addIndex(this.indexBuffer);let f=this.getParticleUpdate(o);this._dynamicUpload=f.dynamicUpdate,this._staticUpload=f.staticUpdate,this.geometry=n}getParticleUpdate(e){let r=Ir(e);return this._generateParticleUpdateCache[r]?this._generateParticleUpdateCache[r]:(this._generateParticleUpdateCache[r]=this.generateParticleUpdate(e),this._generateParticleUpdateCache[r])}generateParticleUpdate(e){return fr(e)}update(e,r){e.length>this._size&&(r=!0,this._size=Math.max(e.length,this._size*1.5|0),this.staticAttributeBuffer=new k(this._size*this._staticStride*4*4),this.dynamicAttributeBuffer=new k(this._size*this._dynamicStride*4*4),this.indexBuffer=be(this._size),this.geometry.indexBuffer.setDataWithSize(this.indexBuffer,this.indexBuffer.byteLength,!0));let o=this.dynamicAttributeBuffer;if(this._dynamicUpload(e,o.float32View,o.uint32View),this._dynamicBuffer.setDataWithSize(this.dynamicAttributeBuffer.float32View,e.length*this._dynamicStride*4,!0),r){let a=this.staticAttributeBuffer;this._staticUpload(e,a.float32View,a.uint32View),this._staticBuffer.setDataWithSize(a.float32View,e.length*this._staticStride*4,!0)}}destroy(){this._staticBuffer.destroy(),this._dynamicBuffer.destroy(),this.geometry.destroy()}};function Ir(t){let e=[];for(let r in t){let o=t[r];e.push(r,o.code,o.dynamic?"d":"s")}return e.join("_")}var lr=`varying vec2 vUV;
varying vec4 vColor;

uniform sampler2D uTexture;

void main(void){
    vec4 color = texture2D(uTexture, vUV) * vColor;
    gl_FragColor = color;
}`;var mr=`attribute vec2 aVertex;
attribute vec2 aUV;
attribute vec4 aColor;

attribute vec2 aPosition;
attribute float aRotation;

uniform mat3 uTranslationMatrix;
uniform float uRound;
uniform vec2 uResolution;
uniform vec4 uColor;

varying vec2 vUV;
varying vec4 vColor;

vec2 roundPixels(vec2 position, vec2 targetSize)
{       
    return (floor(((position * 0.5 + 0.5) * targetSize) + 0.5) / targetSize) * 2.0 - 1.0;
}

void main(void){
    float cosRotation = cos(aRotation);
    float sinRotation = sin(aRotation);
    float x = aVertex.x * cosRotation - aVertex.y * sinRotation;
    float y = aVertex.x * sinRotation + aVertex.y * cosRotation;

    vec2 v = vec2(x, y);
    v = v + aPosition;

    gl_Position = vec4((uTranslationMatrix * vec3(v, 1.0)).xy, 0.0, 1.0);

    if(uRound == 1.0)
    {
        gl_Position.xy = roundPixels(gl_Position.xy, uResolution);
    }

    vUV = aUV;
    vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor;
}
`;var Te=`
struct ParticleUniforms {
  uTranslationMatrix:mat3x3<f32>,
  uColor:vec4<f32>,
  uRound:f32,
  uResolution:vec2<f32>,
};

fn roundPixels(position: vec2<f32>, targetSize: vec2<f32>) -> vec2<f32>
{
  return (floor(((position * 0.5 + 0.5) * targetSize) + 0.5) / targetSize) * 2.0 - 1.0;
}

@group(0) @binding(0) var<uniform> uniforms: ParticleUniforms;

@group(1) @binding(0) var uTexture: texture_2d<f32>;
@group(1) @binding(1) var uSampler : sampler;

struct VSOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv : vec2<f32>,
    @location(1) color : vec4<f32>,
  };
@vertex
fn mainVertex(
  @location(0) aVertex: vec2<f32>,
  @location(1) aPosition: vec2<f32>,
  @location(2) aUV: vec2<f32>,
  @location(3) aColor: vec4<f32>,
  @location(4) aRotation: f32,
) -> VSOutput {
  
   let v = vec2(
       aVertex.x * cos(aRotation) - aVertex.y * sin(aRotation),
       aVertex.x * sin(aRotation) + aVertex.y * cos(aRotation)
   ) + aPosition;

   var position = vec4((uniforms.uTranslationMatrix * vec3(v, 1.0)).xy, 0.0, 1.0);

   if(uniforms.uRound == 1.0) {
       position = vec4(roundPixels(position.xy, uniforms.uResolution), position.zw);
   }

    let vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uniforms.uColor;

  return VSOutput(
   position,
   aUV,
   vColor,
  );
}

@fragment
fn mainFragment(
  @location(0) uv: vec2<f32>,
  @location(1) color: vec4<f32>,
  @builtin(position) position: vec4<f32>,
) -> @location(0) vec4<f32> {

    var sample = textureSample(uTexture, uSampler, uv) * color;
   
    return sample;
}`;var oe=class extends Ye{constructor(){let e=qe.from({vertex:mr,fragment:lr}),r=Qe.from({fragment:{source:Te,entryPoint:"mainFragment"},vertex:{source:Te,entryPoint:"mainVertex"}});super({glProgram:e,gpuProgram:r,resources:{uTexture:O.WHITE.source,uSampler:new Ve({}),uniforms:{uTranslationMatrix:{value:new $,type:"mat3x3<f32>"},uColor:{value:new K(16777215),type:"vec4<f32>"},uRound:{value:1,type:"f32"},uResolution:{value:[0,0],type:"vec2<f32>"}}}})}};var P=class{constructor(e,r){this.state=ye.for2d(),this.localUniforms=new Le({uTranslationMatrix:{value:new $,type:"mat3x3<f32>"},uColor:{value:new Float32Array(4),type:"vec4<f32>"},uRound:{value:1,type:"f32"},uResolution:{value:[0,0],type:"vec2<f32>"}}),this.renderer=e,this.adaptor=r,this.defaultShader=new oe,this.state=ye.for2d(),this._managedContainers=new Ze({renderer:e,type:"renderable",name:"particleContainer"})}validateRenderable(e){return!1}addRenderable(e,r){this.renderer.renderPipes.batch.break(r),r.add(e)}getBuffers(e){return e._gpuData[this.renderer.uid]||this._initBuffer(e)}_initBuffer(e){return e._gpuData[this.renderer.uid]=new te({size:e.particleChildren.length,properties:e._properties}),this._managedContainers.add(e),e._gpuData[this.renderer.uid]}updateRenderable(e){}execute(e){let r=e.particleChildren;if(r.length===0)return;let o=this.renderer,a=this.getBuffers(e);e.texture||(e.texture=r[0].texture);let i=this.state;a.update(r,e._childrenDirty),e._childrenDirty=!1,i.blendMode=$e(e.groupBlendMode,e.texture._source);let n=this.localUniforms.uniforms,s=n.uTranslationMatrix;e.worldTransform.copyTo(s);let p=o.globalUniforms.globalUniformData;s.tx-=p.offset.x,s.ty-=p.offset.y,s.prepend(p.projectionMatrix),n.uResolution=p.resolution,n.uRound=o._roundPixels|e._roundPixels;let f=e.groupColorAlpha,m=p.worldColor,l=(f>>>24)*(m>>>24)/255|0,c=ze(f&16777215,m&16777215);Je((l<<24|c)>>>0,n.uColor,0),this.adaptor.execute(this,e)}destroy(){this._managedContainers.destroy(),this.renderer=null,this.defaultShader&&(this.defaultShader.destroy(),this.defaultShader=null)}};P.extension={type:[h.CanvasPipes],name:"particle"};var ae=class{execute(e,r){let o=e.renderer,a=o.canvasContext.activeContext,i=r.particleChildren,n=r.texture;a.save(),o.canvasContext.setContextTransform(r.worldTransform,r.roundPixels),o.canvasContext.setBlendMode(r.groupBlendMode);let s=r.groupColorAlpha,p=o.filter?.alphaMultiplier??1,f=(s>>>24&255)/255*p;for(let m=0;m<i.length;m++){let l=i[m],c=l.texture||n;if(!c?.source?.resource)continue;let y=l.color,b=(y>>>24&255)/255*f;if(b<=0)continue;let F=y&16777215,Y=((F&255)<<16)+(F&65280)+(F>>16&255),U=c.source.resource;Y!==16777215&&(U=Xe.getTintedCanvas({texture:c},Y));let x=c.frame,w=c.source.resolution,u=x.x*w,g=x.y*w,T=x.width*w,Ie=x.height*w;a.globalAlpha=b;let Oe=-l.anchorX*x.width,ke=-l.anchorY*x.height;l.rotation!==0||l.scaleX!==1||l.scaleY!==1?(a.save(),a.translate(l.x,l.y),a.rotate(l.rotation),a.scale(l.scaleX,l.scaleY),a.drawImage(U,u,g,T,Ie,Oe,ke,x.width,x.height),a.restore()):a.drawImage(U,u,g,T,Ie,l.x+Oe,l.y+ke,x.width,x.height)}a.restore()}};var z=class extends P{constructor(e){super(e,new ae)}};z.extension={type:[h.CanvasPipes],name:"particle"};var ie=class{execute(e,r){let o=e.state,a=e.renderer,i=r.shader||e.defaultShader;i.resources.uTexture=r.texture._source,i.resources.uniforms=e.localUniforms;let n=a.gl,s=e.getBuffers(r);a.shader.bind(i),a.state.set(o),a.geometry.bind(s.geometry,i.glProgram);let f=s.geometry.indexBuffer.data.BYTES_PER_ELEMENT===2?n.UNSIGNED_SHORT:n.UNSIGNED_INT;n.drawElements(n.TRIANGLES,r.particleChildren.length*6,f,0)}};var N=class extends P{constructor(e){super(e,new ie)}};N.extension={type:[h.WebGLPipes],name:"particle"};var ne=class{execute(e,r){let o=e.renderer,a=r.shader||e.defaultShader;a.groups[0]=o.renderPipes.uniformBatch.getUniformBindGroup(e.localUniforms,!0),a.groups[1]=o.texture.getTextureBindGroup(r.texture);let i=e.state,n=e.getBuffers(r);o.encoder.draw({geometry:n.geometry,shader:r.shader||e.defaultShader,state:i,size:r.particleChildren.length*6})}};var H=class extends P{constructor(e){super(e,new ne)}};H.extension={type:[h.WebGPUPipes],name:"particle"};v.add(N);v.add(H);v.add(z);var Or=new We(0,0,0,0),kr=48,ur=class Ce extends je{constructor(e={}){e={...Ce.defaultOptions,...e,dynamicProperties:{...Ce.defaultOptions.dynamicProperties,...e?.dynamicProperties}};let{dynamicProperties:r,shader:o,roundPixels:a,texture:i,particles:n,...s}=e;super({label:"ParticleContainer",...s}),this.renderPipeId="particle",this.batched=!1,this._childrenDirty=!1,this.texture=i||null,this.shader=o,this._properties={};for(let p in Se){let f=Se[p],m=r[p];this._properties[p]={...f,dynamic:m}}this.allowChildren=!0,this.roundPixels=a??!1,this.particleChildren=n??[]}addParticle(...e){for(let r=0;r<e.length;r++)this.particleChildren.push(e[r]);return this.onViewUpdate(),e[0]}removeParticle(...e){if(e.length>kr)return this._removeParticlesInOnePass(e)&&this.onViewUpdate(),e[0];let r=!1;for(let o=0;o<e.length;o++){let a=this.particleChildren.indexOf(e[o]);a>-1&&(this.particleChildren.splice(a,1),r=!0)}return r&&this.onViewUpdate(),e[0]}_removeParticlesInOnePass(e){let r=new Map;for(let n=0;n<e.length;n++){let s=e[n];r.set(s,(r.get(s)??0)+1)}let o=this.particleChildren,a=o.length,i=0;for(let n=0;n<a;n++){let s=o[n],p=r.get(s);p?r.set(s,p-1):o[i++]=s}return o.length=i,i!==a}update(){this._childrenDirty=!0}onViewUpdate(){this._childrenDirty=!0,super.onViewUpdate()}get bounds(){return Or}updateBounds(){}destroy(e=!1){if(super.destroy(e),typeof e=="boolean"?e:e?.texture){let o=typeof e=="boolean"?e:e?.textureSource,a=this.texture??this.particleChildren[0]?.texture;a&&a.destroy(o)}this.texture=null,this.shader?.destroy()}removeParticles(e,r){e??(e=0),r??(r=this.particleChildren.length);let o=this.particleChildren.splice(e,r-e);return this.onViewUpdate(),o}removeParticleAt(e){let r=this.particleChildren.splice(e,1);return this.onViewUpdate(),r[0]}addParticleAt(e,r){return this.particleChildren.splice(r,0,e),this.onViewUpdate(),e}addChild(...e){throw new Error("ParticleContainer.addChild() is not available. Please use ParticleContainer.addParticle()")}removeChild(...e){throw new Error("ParticleContainer.removeChild() is not available. Please use ParticleContainer.removeParticle()")}removeChildren(e,r){throw new Error("ParticleContainer.removeChildren() is not available. Please use ParticleContainer.removeParticles()")}removeChildAt(e){throw new Error("ParticleContainer.removeChildAt() is not available. Please use ParticleContainer.removeParticleAt()")}getChildAt(e){throw new Error("ParticleContainer.getChildAt() is not available. Please use ParticleContainer.getParticleAt()")}setChildIndex(e,r){throw new Error("ParticleContainer.setChildIndex() is not available. Please use ParticleContainer.setParticleIndex()")}getChildIndex(e){throw new Error("ParticleContainer.getChildIndex() is not available. Please use ParticleContainer.getParticleIndex()")}addChildAt(e,r){throw new Error("ParticleContainer.addChildAt() is not available. Please use ParticleContainer.addParticleAt()")}swapChildren(e,r){throw new Error("ParticleContainer.swapChildren() is not available. Please use ParticleContainer.swapParticles()")}reparentChild(...e){throw new Error("ParticleContainer.reparentChild() is not available with the particle container")}reparentChildAt(e,r){throw new Error("ParticleContainer.reparentChildAt() is not available with the particle container")}};ur.defaultOptions={dynamicProperties:{vertex:!1,position:!0,rotation:!1,uvs:!1,color:!1},roundPixels:!1};var Lr=ur;var cr={extension:{type:h.Environment,name:"browser",priority:-1},test:()=>!0,load:async()=>{await import("./browserAll-NEQZXA2X.js")}};var dr={extension:{type:h.Environment,name:"webworker",priority:0},test:()=>typeof self<"u"&&self.WorkerGlobalScope!==void 0,load:async()=>{await import("./webworkerAll-Z4LPEZWS.js")}};v.add(cr,dr);var j=(t,e,r)=>Object.defineProperty(t,e,{value:r,enumerable:!1,writable:!0,configurable:!0}),Vr=(t,e)=>e&t.entityMask;var Wr=t=>{let e=t?typeof t=="function"?t():t:{versioning:!1,versionBits:8},r=e.versionBits??8,o=e.versioning??!1,a=32-r,i=(1<<a)-1,n=a,s=(1<<r)-1<<n;return{aliveCount:0,dense:[],sparse:[],maxId:0,versioning:o,versionBits:r,entityMask:i,versionShift:n,versionMask:s}},zr=t=>{if(t.aliveCount<t.dense.length){let r=t.dense[t.aliveCount],o=r;return t.sparse[o]=t.aliveCount,t.aliveCount++,r}let e=++t.maxId;return t.dense.push(e),t.sparse[e]=t.aliveCount,t.aliveCount++,e};var yr=(t,e)=>{let r=Vr(t,e),o=t.sparse[r];return o!==void 0&&o<t.aliveCount&&t.dense[o]===e},d=Symbol.for("bitecs_internal"),Nr=(t,e)=>j(t||{},d,{entityIndex:e||Wr(),entityMasks:[[]],entityComponents:new Map,bitflag:1,componentMap:new Map,componentCount:0,queries:new Set,queriesHashMap:new Map,notQueries:new Set,dirtyQueries:new Set,entitiesWithRelations:new Set,hierarchyData:new Map,hierarchyActiveRelations:new Set,hierarchyQueryCache:new Map});function ba(...t){let e,r;return t.forEach(o=>{typeof o=="object"&&"dense"in o&&"sparse"in o&&"aliveCount"in o?e=o:typeof o=="object"&&(r=o)}),Nr(r,e)}var B=()=>{let t=[],e=[],r=o=>t[e[o]]===o;return{add:o=>{r(o)||(e[o]=t.push(o)-1)},remove:o=>{if(!r(o))return;let a=e[o],i=t.pop();i!==o&&(t[a]=i,e[i]=a)},has:r,sparse:e,dense:t,reset:()=>{t.length=0,e.length=0},sort:o=>{t.sort(o);for(let a=0;a<t.length;a++)e[t[a]]=a}}},xr=typeof SharedArrayBuffer<"u"?SharedArrayBuffer:ArrayBuffer,vr=(t=1e3)=>{let e=[],r=0,o=new Uint32Array(new xr(t*4)),a=i=>i<e.length&&e[i]<r&&o[e[i]]===i;return{add:i=>{if(!a(i)){if(r>=o.length){let n=new Uint32Array(new xr(o.length*2*4));n.set(o),o=n}o[r]=i,e[i]=r,r++}},remove:i=>{if(!a(i))return;r--;let n=e[i],s=o[r];o[n]=s,e[s]=n},has:a,sparse:e,get dense(){return new Uint32Array(o.buffer,0,r)},reset:()=>{r=0,e.length=0},sort:i=>{let n=Array.from(o.subarray(0,r));n.sort(i);for(let s=0;s<n.length;s++)o[s]=n[s];for(let s=0;s<r;s++)e[o[s]]=s}}},se=()=>{let t=new Set;return{subscribe:e=>(t.add(e),()=>{t.delete(e)}),notify:(e,...r)=>Array.from(t).reduce((o,a)=>{let i=a(e,...r);return i&&typeof i=="object"?{...o,...i}:o},{})}},le=Symbol.for("bitecs-relation"),_=Symbol.for("bitecs-pairTarget"),_e=Symbol.for("bitecs-isPairComponent"),Be=Symbol.for("bitecs-relationData"),Sr=()=>{let t={pairsMap:new Map,initStore:void 0,exclusiveRelation:!1,autoRemoveSubject:!1,onTargetRemoved:void 0},e=r=>{if(r===void 0)throw Error("Relation target is undefined");let o=r==="*"?S:r;if(!t.pairsMap.has(o)){let a=t.initStore?t.initStore(r):{};j(a,le,e),j(a,_,o),j(a,_e,!0),t.pairsMap.set(o,a)}return t.pairsMap.get(o)};return j(e,Be,t),e};var G=(t,e)=>{if(t===void 0)throw Error("Relation is undefined");return t(e)},M=(t,e,r)=>{let o=Ur(t,e),a=[];for(let i of o)i[le]===r&&i[_]!==S&&!Yr(i[_])&&a.push(i[_]);return a};var Hr=Symbol.for("bitecs-wildcard");function jr(){let t=Sr();return Object.defineProperty(t,Hr,{value:!0,enumerable:!1,writable:!1,configurable:!1}),t}function Xr(){let t=Symbol.for("bitecs-global-wildcard");return globalThis[t]||(globalThis[t]=jr()),globalThis[t]}var S=Xr();function qr(){return Sr()}function Qr(){let t=Symbol.for("bitecs-global-isa");return globalThis[t]||(globalThis[t]=qr()),globalThis[t]}var pe=Qr();function Yr(t){return t?Object.getOwnPropertySymbols(t).includes(Be):!1}var Kr=64,C=4294967295,br=1024;function Tr(t,e){let{depths:r}=t;if(e<r.length)return r;let o=Math.max(e+1,r.length*2,r.length+br),a=new Uint32Array(o);return a.fill(C),a.set(r),t.depths=a,a}function Cr(t,e,r,o){let{depthToEntities:a}=t;if(o!==void 0&&o!==C){let i=a.get(o);i&&(i.remove(e),i.dense.length===0&&a.delete(o))}r!==C&&(a.has(r)||a.set(r,vr()),a.get(r).add(e))}function $r(t,e){e>t.maxDepth&&(t.maxDepth=e)}function Me(t,e,r,o){t.depths[e]=r,Cr(t,e,r,o),$r(t,r)}function Pr(t,e){t[d].hierarchyQueryCache.delete(e)}function Gr(t,e){let r=t[d];return r.hierarchyActiveRelations.has(e)||(r.hierarchyActiveRelations.add(e),Ee(t,e),Jr(t,e)),r.hierarchyData.get(e)}function Jr(t,e){let r=Ue(t,[G(e,S)]);for(let a of r)Ge(t,e,a);let o=new Set;for(let a of r)for(let i of M(t,a,e))o.has(i)||(o.add(i),Ge(t,e,i))}function Ee(t,e){let r=t[d];if(!r.hierarchyData.has(e)){let o=Math.max(br,r.entityIndex.dense.length*2),a=new Uint32Array(o);a.fill(C),r.hierarchyData.set(e,{depths:a,dirty:B(),depthToEntities:new Map,maxDepth:0})}}function wr(t,e,r,o=new Set){if(o.has(r))return 0;o.add(r);let a=M(t,r,e);if(a.length===0)return 0;if(a.length===1)return Pe(t,e,a[0],o)+1;let i=1/0;for(let n of a){let s=Pe(t,e,n,o);if(s<i&&(i=s,i===0))break}return i===1/0?0:i+1}function Pe(t,e,r,o){let a=t[d];Ee(t,e);let i=a.hierarchyData.get(e),{depths:n}=i;if(n=Tr(i,r),n[r]===C){let s=wr(t,e,r,o);return Me(i,r,s),s}return n[r]}function Ge(t,e,r){return Pe(t,e,r,new Set)}function Rr(t,e,r,o,a=B()){if(a.has(r))return;a.add(r);let i=Ue(t,[e(r)]);for(let n of i)o.add(n),Rr(t,e,n,o,a)}function Zr(t,e,r,o,a=new Set){let i=t[d];if(!i.hierarchyActiveRelations.has(e))return;Ee(t,e);let n=i.hierarchyData.get(e);if(a.has(r)){n.dirty.add(r);return}a.add(r);let{depths:s,dirty:p}=n,f=o!==void 0?Ge(t,e,o)+1:0;if(f>Kr)return;let m=s[r];Me(n,r,f,m===C?void 0:m),m!==f&&(Rr(t,e,r,p,B()),Pr(t,e))}function et(t,e,r){let o=t[d];if(!o.hierarchyActiveRelations.has(e))return;let a=o.hierarchyData.get(e),{depths:i}=a;i=Tr(a,r),Ar(t,e,r,i,B()),Pr(t,e)}function Ar(t,e,r,o,a){if(a.has(r))return;a.add(r);let i=t[d].hierarchyData.get(e);if(r<o.length){let s=o[r];s!==C&&(i.depths[r]=C,Cr(i,r,C,s))}let n=Ue(t,[e(r)]);for(let s of n)Ar(t,e,s,o,a)}function _r(t,e){let r=t[d].hierarchyData.get(e);if(!r)return;let{dirty:o,depths:a}=r;if(o.dense.length!==0){for(let i of o.dense)if(a[i]===C){let n=wr(t,e,i);Me(r,i,n)}o.reset()}}function rt(t,e,r,o={}){let a=t[d];Gr(t,e);let i=fe(t,[e,...r]),n=a.hierarchyQueryCache.get(e);if(n&&n.hash===i)return n.result;_r(t,e),Mr(t,r,o);let s=a.queriesHashMap.get(fe(t,r)),p=a.hierarchyData.get(e),{depths:f}=p;s.sort((l,c)=>{let y=f[l],b=f[c];return y!==b?y-b:l-c});let m=(o.buffered,s.dense);return a.hierarchyQueryCache.set(e,{hash:i,result:m}),m}function tt(t,e,r,o={}){let a=Gr(t,e);_r(t,e);let i=a.depthToEntities.get(r);return i?(o.buffered,i.dense):o.buffered?new Uint32Array(0):[]}var R=Symbol.for("bitecs-opType"),Q=Symbol.for("bitecs-opTerms"),Fe=t=>(...e)=>({[R]:t,[Q]:e}),Ta=Fe("Or"),Ca=Fe("And"),Pa=Fe("Not");var hr=Symbol.for("bitecs-hierarchyType"),ot=Symbol.for("bitecs-hierarchyRel"),at=Symbol.for("bitecs-hierarchyDepth");var A=Symbol.for("bitecs-modifierType"),Ga={[A]:"buffer"},wa={[A]:"nested"};var Br=t=>(...e)=>({[R]:t,[Q]:e}),Ra=Br("add"),Aa=Br("remove");var fe=(t,e)=>{let r=t[d],o=i=>(r.componentMap.has(i)||q(t,i),r.componentMap.get(i).id),a=i=>R in i?`${i[R].toLowerCase()}(${i[Q].map(a).sort().join(",")})`:o(i).toString();return e.map(a).sort().join("-")},gr=(t,e,r={})=>{let o=t[d],a=fe(t,e),i=[],n=u=>{R in u?u[Q].forEach(n):(o.componentMap.has(u)||q(t,u),i.push(u))};e.forEach(n);let s=[],p=[],f=[],m=(u,g)=>{g.forEach(T=>{o.componentMap.has(T)||q(t,T),u.push(T)})};e.forEach(u=>{if(R in u){let{[R]:g,[Q]:T}=u;if(g==="Not")m(p,T);else if(g==="Or")m(f,T);else if(g==="And")m(s,T);else throw new Error(`Nested combinator ${g} not supported yet - use simple queries for best performance`)}else o.componentMap.has(u)||q(t,u),s.push(u)});let l=i.map(u=>o.componentMap.get(u)),c=[...new Set(l.map(u=>u.generationId))],y=(u,g)=>(u[g.generationId]=(u[g.generationId]||0)|g.bitflag,u),b=s.map(u=>o.componentMap.get(u)).reduce(y,{}),F=p.map(u=>o.componentMap.get(u)).reduce(y,{}),Y=f.map(u=>o.componentMap.get(u)).reduce(y,{}),U=l.reduce(y,{}),x=Object.assign(r.buffered?vr():B(),{allComponents:i,orComponents:f,notComponents:p,masks:b,notMasks:F,orMasks:Y,hasMasks:U,generations:c,toRemove:B(),addObservable:se(),removeObservable:se(),queues:{}});o.queries.add(x),o.queriesHashMap.set(a,x),l.forEach(u=>{u.queries.add(x)}),p.length&&o.notQueries.add(x);let w=o.entityIndex;for(let u=0;u<w.aliveCount;u++){let g=w.dense[u];E(t,g,De)||me(t,x,g)&&ue(x,g)}return x};function Mr(t,e,r={}){let o=t[d],a=fe(t,e),i=o.queriesHashMap.get(a);return i?r.buffered&&!("buffer"in i.dense)&&(i=gr(t,e,{buffered:!0})):i=gr(t,e,r),r.buffered,i.dense}function Ue(t,e,...r){let o=e.find(p=>p&&typeof p=="object"&&hr in p),a=e.filter(p=>!(p&&typeof p=="object"&&hr in p)),i=!1,n=!0,s=r.some(p=>p&&typeof p=="object"&&A in p);for(let p of r)if(s&&p&&typeof p=="object"&&A in p){let f=p;f[A]==="buffer"&&(i=!0),f[A]==="nested"&&(n=!1)}else if(!s){let f=p;f.buffered!==void 0&&(i=f.buffered),f.commit!==void 0&&(n=f.commit)}if(o){let{[ot]:p,[at]:f}=o;return f!==void 0?tt(t,p,f,{buffered:i}):rt(t,p,a,{buffered:i})}return n&&nt(t),Mr(t,a,{buffered:i})}function me(t,e,r){let o=t[d],{masks:a,notMasks:i,orMasks:n,generations:s}=e,p=Object.keys(n).length===0;for(let f=0;f<s.length;f++){let m=s[f],l=a[m],c=i[m],y=n[m],b=o.entityMasks[m][r];if(c&&b&c||l&&(b&l)!==l)return!1;y&&b&y&&(p=!0)}return p}var ue=(t,e)=>{if(t.toRemove.has(e)){t.toRemove.remove(e),t.addObservable.notify(e);return}t.has(e)||(t.add(e),t.addObservable.notify(e))},it=t=>{for(let e=0;e<t.toRemove.dense.length;e++){let r=t.toRemove.dense[e];t.remove(r)}t.toRemove.reset()},nt=t=>{let e=t[d];e.dirtyQueries.size&&(e.dirtyQueries.forEach(it),e.dirtyQueries.clear())},Er=(t,e,r)=>{let o=t[d];!e.has(r)||e.toRemove.has(r)||(e.toRemove.add(r),o.dirtyQueries.add(e),e.removeObservable.notify(r))};var q=(t,e)=>{if(!e)throw new Error("bitECS - Cannot register null or undefined component");let r=t[d],o=new Set,a={id:r.componentCount++,generationId:r.entityMasks.length-1,bitflag:r.bitflag,ref:e,queries:o,setObservable:se(),getObservable:se()};return r.componentMap.set(e,a),r.bitflag*=2,r.bitflag>=2**31&&(r.bitflag=1,r.entityMasks.push([])),a};var E=(t,e,r)=>{let o=t[d],a=o.componentMap.get(r);if(!a)return!1;let{generationId:i,bitflag:n}=a;return(o.entityMasks[i][e]&n)===n},st=(t,e,r)=>{let o=t[d].componentMap.get(r);if(o&&E(t,e,r))return o.getObservable.notify(e)};var Fr=(t,e,r,o,a=new Set)=>{if(!a.has(o)){a.add(o),we(e,r,pe(o));for(let i of Ur(e,o))if(i!==De&&!E(e,r,i)){we(e,r,i);let n=t.componentMap.get(i);if(n?.setObservable){let s=st(e,o,i);n.setObservable.notify(r,s)}}for(let i of M(e,o,pe))Fr(t,e,r,i,a)}};var we=(t,e,r)=>{if(!Ae(t,e))throw new Error(`Cannot add component - entity ${e} does not exist in the world.`);let o=t[d],a="component"in r?r.component:r,i="data"in r?r.data:void 0;o.componentMap.has(a)||q(t,a);let n=o.componentMap.get(a);if(E(t,e,a))return i!==void 0&&n.setObservable.notify(e,i),!1;let{generationId:s,bitflag:p,queries:f}=n;if(o.entityMasks[s][e]|=p,E(t,e,De)||f.forEach(m=>{me(t,m,e)?ue(m,e):Er(t,m,e)}),o.entityComponents.get(e).add(a),i!==void 0&&n.setObservable.notify(e,i),a[_e]){let m=a[le],l=a[_];if(Re(t,e,G(m,S),G(S,l)),typeof l=="number"&&(Re(t,l,G(S,e),G(S,m)),o.entitiesWithRelations.add(l),o.entitiesWithRelations.add(e)),o.entitiesWithRelations.add(l),m[Be].exclusiveRelation===!0&&l!==S){let c=M(t,e,m)[0];c!=null&&c!==l&&X(t,e,m(c))}if(m===pe){let c=M(t,e,pe);for(let y of c)Fr(o,t,e,y)}Zr(t,m,e,typeof l=="number"?l:void 0)}return!0};function Re(t,e,...r){(Array.isArray(r[0])?r[0]:r).forEach(o=>{we(t,e,o)})}var X=(t,e,...r)=>{let o=t[d];if(!Ae(t,e))throw new Error(`Cannot remove component - entity ${e} does not exist in the world.`);r.forEach(a=>{if(!E(t,e,a))return;let i=o.componentMap.get(a),{generationId:n,bitflag:s,queries:p}=i;if(o.entityMasks[n][e]&=~s,p.forEach(f=>{f.toRemove.remove(e),me(t,f,e)?ue(f,e):Er(t,f,e)}),o.entityComponents.get(e).delete(a),a[_e]){let f=a[_],m=a[le];et(t,m,e),X(t,e,G(S,f)),typeof f=="number"&&Ae(t,f)&&(X(t,f,G(S,e)),X(t,f,G(S,m))),M(t,e,m).length===0&&X(t,e,G(m,S))}})};var De={};function _a(t,...e){let r=t[d],o=zr(r.entityIndex);return r.notQueries.forEach(a=>{me(t,a,o)&&ue(a,o)}),r.entityComponents.set(o,new Set),e.length>0&&Re(t,o,e),o}var Ur=(t,e)=>{let r=t[d];if(e===void 0)throw new Error("getEntityComponents: entity id is undefined.");if(!yr(r.entityIndex,e))throw new Error(`getEntityComponents: entity ${e} does not exist in the world.`);return Array.from(r.entityComponents.get(e))},Ae=(t,e)=>yr(t[d].entityIndex,e);export{te as a,ir as b,Dr as c,Lr as d,ba as e,we as f,_a as g};
