import * as THREE from 'three';

// The sky and the reflected ray use the same light, wind and cloud field.
// Sampling in direction space avoids an extra render target on phones.
export const skyLight = {
  uCloudTime: { value: 0 }, uStorm: { value: 0 }, uGlow: { value: 0 }, uDetail: { value: false },
  uCloud: { value: new THREE.Color() },
  uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uFog: { value: new THREE.Color() },
  uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(-0.3, 0.4, -1) }, uNight: { value: 0 },
};

export const atmosphere = /* glsl */ `
  uniform vec3 uTop, uHor, uFog, uSun, uSunDir, uCloud;
  uniform float uNight, uCloudTime, uStorm, uGlow;
  uniform bool uDetail;
  float skyHash(vec2 p) {
    vec3 v = fract(p.xyx * vec3(0.1031,0.1030,0.0973));
    v += dot(v, v.yzx + 33.33);
    return fract((v.x + v.y) * v.z);
  }
  float cloudLayer(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(skyHash(i), skyHash(i+vec2(1,0)), f.x),
               mix(skyHash(i+vec2(0,1)), skyHash(i+vec2(1,1)), f.x), f.y);
  }
  vec3 skyRadiance(vec3 d, bool reflection) {
    float h = d.y;
    float sd = clamp(dot(d, uSunDir), 0.0, 1.0);
    float dusk = (1.0 - smoothstep(0.08,0.48,uSunDir.y)) * (1.0-uNight);
    vec3 col = mix(uHor, uTop, pow(smoothstep(-0.02, 0.59, h), 0.74));
    col += vec3(0.28,0.058,0.11) * dusk * exp(-abs(h-0.18)*9.0);
    col = mix(col, uFog, 1.0 - smoothstep(-0.06, 0.04, h));
    float disc = smoothstep(0.9987-uNight*0.0004, 0.9991, sd);
    float halo = pow(sd, 180.0)*0.37 + pow(sd, 14.0)*0.33;
    col += uSun * (disc*1.65 + halo*(1.0-0.68*uNight)) * (1.0-0.88*uStorm);
    if (h > 0.01) {
      vec2 uv = d.xz * vec2(3.5,2.4) / (h + 0.19) + vec2(uCloudTime*0.029,0.0);
      float field = cloudLayer(uv);
      float light = 0.0;
      if (uDetail) {
        // Approximate light scattering along the sunward edge of each bank.
        light = clamp((field-cloudLayer(uv+uSunDir.xz*0.23))*3.0, -0.45, 0.65);
        field = field*0.65 + cloudLayer(uv*2.7)*0.24 + cloudLayer(uv*6.9)*0.11;
        if (!reflection) field += 0.042*(cloudLayer(uv*16.0)-0.5);
      } else field = field*0.73 + cloudLayer(uv*3.1)*0.27;
      float edge = 0.57 - 0.24*uStorm;
      float cover = smoothstep(edge-0.095,edge+0.09,field)*smoothstep(0.01,0.14,h);
      float depth = smoothstep(edge-0.05,edge+0.26,field);
      vec3 shade = mix(uTop*0.65,uFog*0.76,0.42);
      vec3 bank = mix(uCloud*0.74+uSun*0.28,shade,clamp(depth*0.7-light*0.52,0.0,1.0));
      bank = mix(bank, uTop*0.52, uStorm*0.86);
      bank = mix(bank, mix(uCloud*0.64,uTop,depth), uNight);
      bank += uSun*(1.0-depth)*pow(sd,9.0)*(0.85-0.64*uStorm)*(1.0-uNight);
      col = mix(col, bank + vec3(0.34,0.44,0.55)*uGlow, cover*(0.72+0.24*uStorm));
    }
    return col;
  }
`;
