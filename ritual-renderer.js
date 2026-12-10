(() => {
  const vertexSource = `
    attribute vec2 position;
    varying vec2 screenUV;
    void main() {
      screenUV = position * vec2(.5, -.5) + .5;
      gl_Position = vec4(position, 0., 1.);
    }
  `;

  const fragmentSource = `
    #extension GL_OES_standard_derivatives : enable
    precision highp float;
    varying vec2 screenUV;
    uniform vec2 frameSize;
    uniform vec2 viewSize;
    uniform vec3 walkRect;
    uniform float horizon;
    uniform float scrollProgress;
    uniform float seconds;
    uniform float skyReveal;
    uniform float cloudReveal;
    uniform vec2 borderSize;
    uniform sampler2D skyPlate;
    uniform sampler2D walkFrame;
    uniform sampler2D trailMap;

    const vec3 paper = vec3(246., 242., 231.) / 255.;
    const vec3 ink = vec3(26., 20., 18.) / 255.;
    const vec3 accent = vec3(194., 85., 42.) / 255.;

    float hash(vec2 cell) {
      vec3 bits = fract(vec3(cell.xyx) * .1031);
      bits += dot(bits, bits.yzx + 33.33);
      return fract((bits.x + bits.y) * bits.z);
    }

    float noise(vec2 point) {
      vec2 cell = floor(point);
      vec2 local = fract(point);
      vec2 weight = local * local * (3. - 2. * local);
      return mix(mix(hash(cell), hash(cell + vec2(1., 0.)), weight.x),
                 mix(hash(cell + vec2(0., 1.)), hash(cell + 1.), weight.x), weight.y);
    }

    float worley(vec2 point) {
      vec2 cell = floor(point);
      vec2 local = fract(point);
      float nearest = 2.;
      for (int row = -1; row <= 1; row++) {
        for (int column = -1; column <= 1; column++) {
          vec2 offset = vec2(float(column), float(row));
          vec2 sampleCell = cell + offset;
          vec2 center = vec2(hash(sampleCell), hash(sampleCell + 31.7));
          vec2 displacement = offset + center - local;
          nearest = min(nearest, dot(displacement, displacement));
        }
      }
      return sqrt(nearest);
    }

    float softStep(float edge, float value) {
      float width = max(.00001, length(vec2(dFdx(value), dFdy(value))) * .7071);
      return smoothstep(edge - width, edge + width, value);
    }

    float luma(vec3 color) {
      return dot(color, vec3(.2126, .7152, .0722));
    }

    vec3 paintSky(vec2 position, vec2 uv, float time, float trail) {
      float height = max(viewSize.x / 1.7684, viewSize.y) * 1.02;
      vec2 plateUV = (position - .5 * viewSize) / (height * vec2(1.7684, 1.)) + .5;
      plateUV += vec2(sin(time * .21) * .012,
                      (sin(plateUV.x * 7.) + sin(plateUV.x * 5.3)) * .004);
      plateUV.y = min(plateUV.y, 1.4 - plateUV.y);
      vec3 plate = texture2D(skyPlate, clamp(plateUV, 0., 1.)).rgb;
      float quantized = floor(skyReveal * 84.) / 84.;
      float inverse = (quantized < 1. ? exp2(-10. * quantized) : 0.) - trail * .05;
      float grain = sin(-time + uv.x * 30. + uv.y * 12.) * .5 + .5;
      float distanceFromBase = clamp(1.1 * length(vec2((uv.x - .5) * 2., 1. - uv.y)), 0., 1.);
      float line = softStep(.6, inverse * 1.2 + distanceFromBase * .25 - luma(plate) * .8 +
                              grain * .08 + .3 - scrollProgress * 1.35 * 3.1534 * .025);
      return mix(plate, vec3(27., 25., 23.) / 255., line);
    }

    vec2 cloudLayers(vec2 position, float time, float trail) {
      vec2 relative = (position - vec2(viewSize.x * .5, horizon)) / walkRect.z;
      if (relative.y < -.65 || cloudReveal <= 0.) return vec2(0.);
      float drift = -floor(time * 24.) * .004;
      vec2 coord = relative * 3. - vec2(-drift * 1.7, drift * .5);
      float puff1 = 1. - worley(coord * 1.35 + vec2(drift * 1.3, 0.));
      float puff2 = 1. - worley(coord * 2.9 - vec2(drift * 2.1, drift * .7) + 5.7);
      float puffs = clamp(puff1 * .62 + puff2 * .38, 0., 1.);
      vec2 octave = coord * 1.4 + drift * .25 + 9.1;
      float texture = smoothstep(.2, .8, .55 * noise(octave) + .3 * noise(octave * 2.) +
                                  .15 * noise(octave * 4.));
      float halo = pow(1. - smoothstep(.15, 1., length(relative / vec2(.72, .5))), 1.6);
      float ground = smoothstep(-.13, .05, relative.y);
      float value = clamp(halo * 1.15 + ground * 1.3 + .12 + trail * .03 -
                          (1. - puffs) * .62 - texture * .2, 0., 1.) * cloudReveal;
      float grow = scrollProgress * (1.35 / 2.35) * .12;
      float uvY = clamp((.7 - relative.y) / 2.9, 0., 1.);
      float scan = pow(max(0., smoothstep(0., .8, uvY) - grow), 2.);
      float mask = softStep(0., value - scan);
      float rim = (softStep(-.035, value - scan) - mask) * (1. - smoothstep(.008, .045, grow));
      return vec2(mask, rim);
    }

    float monkAlpha(vec3 sampleColor, vec2 uv) {
      float light = luma(sampleColor);
      float bright = max(sampleColor.r, max(sampleColor.g, sampleColor.b));
      float dark = min(sampleColor.r, min(sampleColor.g, sampleColor.b));
      float neutral = 1. - smoothstep(.12, .26, (bright - dark) / (bright + .28));
      float removed = neutral * max(smoothstep(.62, .80, light), smoothstep(.34, .52, light));
      removed = max(removed, neutral * (1. - smoothstep(.30, .40, uv.y)));
      float figure = smoothstep(.40, .43, uv.x) * (1. - smoothstep(.59, .62, uv.x));
      removed = max(removed, neutral * (1. - smoothstep(.46, .53, uv.y)) * (1. - figure));
      return (1. - removed) * smoothstep(0., .02, uv.y) *
             smoothstep(0., .02, min(uv.x, 1. - uv.x));
    }

    float wind(vec2 uv, float time) {
      float opacity = 0.;
      for (int index = 0; index < 7; index++) {
        float band = float(index);
        float y = .5 + band * .062 + .012 * sin(uv.x * 6. + band * 1.7 + time * .4);
        float width = abs(uv.y - y) * walkRect.z;
        float dashes = noise(vec2(uv.x * 26. - time * (2.4 + band * .2) + band * 13., band * 3.1));
        opacity = max(opacity, (1. - smoothstep(.4, 1.2, width)) * smoothstep(.76, .8, dashes));
      }
      return opacity * .8;
    }

    void main() {
      vec2 position = screenUV * frameSize - .5 * (frameSize - viewSize);
      vec2 uv = position / viewSize;
      float time = floor(seconds * 24.) / 24.;
      float trail = texture2D(trailMap, clamp(uv, 0., 1.)).r;
      vec3 color = paintSky(position, uv, time, trail);
      vec2 clouds = cloudLayers(position, time, trail);
      color = mix(mix(color, accent, clouds.y), paper, clouds.x);
      vec2 walkUV = vec2((position.x - viewSize.x * .5) / walkRect.x + .5,
                         (position.y - walkRect.y) / walkRect.z + .5);
      if (all(greaterThanEqual(walkUV, vec2(0.))) && all(lessThanEqual(walkUV, vec2(1.)))) {
        vec3 film = texture2D(walkFrame, walkUV).rgb;
        float subject = monkAlpha(film, walkUV);
        color = mix(color, film, subject);
        color = mix(color, ink, wind(walkUV, time) * clouds.x * (1. - subject));
      }
      vec2 edge = abs(position - viewSize * .5) - borderSize;
      float distance = length(max(edge, vec2(0.))) + min(max(edge.x, edge.y), 0.);
      float border = smoothstep(-1., 2.2, distance);
      border *= 1. - trail * (1. - smoothstep(0., 40., distance));
      float strokeTime = floor(seconds * 8.) * .5;
      border -= noise(position * .11 + strokeTime * vec2(23., 100.)) * .6 *
                (1. - smoothstep(3.5, 8., distance));
      vec3 borderColor = mix(ink, paper, softStep(.4, border));
      gl_FragColor = vec4(mix(color, borderColor, softStep(.001, border)), 1.);
    }
  `;

  function createProgram(gl) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn("The Brace Ritual shader", gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        gl.deleteProgram(program);
        return null;
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("The Brace Ritual program", gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    return program;
  }

  const clamp = value => Math.min(1, Math.max(0, value));

  window.createRitualRenderer = function ({canvas, walk, sky, still}) {
    const gl = canvas.getContext("webgl", {alpha: false, antialias: true, depth: false, stencil: false});
    if (!gl) return {draw: () => false};

    const trail = document.createElement("canvas");
    trail.width = 160;
    trail.height = 90;
    const brush = trail.getContext("2d");
    const finePointer = matchMedia("(pointer: fine)");
    const uniforms = {};
    const textures = [];
    const blockedSources = new Map();
    let active = false;
    let skySource = "";
    let frameSource = null;
    let frameTime = -1;
    let previousPointer;
    let previousTime = -1;

    function initialize() {
      active = false;
      if (!gl.getExtension("OES_standard_derivatives")) return;
      const program = createProgram(gl);
      if (!program) return;
      gl.useProgram(program);
      const positions = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "position");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      for (const name of ["frameSize", "viewSize", "walkRect", "horizon", "scrollProgress",
                          "seconds", "skyReveal", "cloudReveal", "borderSize"]) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      ["skyPlate", "walkFrame", "trailMap"].forEach((name, index) => {
        gl.uniform1i(gl.getUniformLocation(program, name), index);
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + index);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        for (const attribute of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
          gl.texParameteri(gl.TEXTURE_2D, attribute, gl.CLAMP_TO_EDGE);
        }
        for (const attribute of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
          gl.texParameteri(gl.TEXTURE_2D, attribute, gl.LINEAR);
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        textures[index] = texture;
      });
      brush.fillStyle = "black";
      brush.fillRect(0, 0, trail.width, trail.height);
      skySource = "";
      frameSource = null;
      blockedSources.clear();
      previousPointer = null;
      active = true;
    }

    function upload(source, index) {
      if (blockedSources.has(source) && blockedSources.get(source) === source.currentSrc) return false;
      gl.activeTexture(gl.TEXTURE0 + index);
      gl.bindTexture(gl.TEXTURE_2D, textures[index]);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
        return true;
      } catch (error) {
        if (error.name === "SecurityError") blockedSources.set(source, source.currentSrc);
        return false;
      }
    }

    function updateTrail(pointerX, pointerY, elapsed, reduced) {
      if (!finePointer.matches || reduced) {
        if (previousPointer) {
          brush.fillStyle = "black";
          brush.fillRect(0, 0, trail.width, trail.height);
          upload(trail, 2);
        }
        previousPointer = null;
        return;
      }
      const left = (pointerX + 1) * .5 * trail.width;
      const top = (pointerY + 1) * .5 * trail.height;
      brush.fillStyle = `rgba(0,0,0,${1 - Math.pow(.94, elapsed * 60)})`;
      brush.fillRect(0, 0, trail.width, trail.height);
      if (previousPointer) {
        const distance = Math.hypot(left - previousPointer.left, top - previousPointer.top);
        if (distance > .02) {
          const gradient = brush.createRadialGradient(left, top, 0, left, top, 10);
          gradient.addColorStop(0, `rgba(255,255,255,${.5 * Math.min(1, distance / 6)})`);
          gradient.addColorStop(1, "rgba(255,255,255,0)");
          brush.globalCompositeOperation = "lighter";
          brush.fillStyle = gradient;
          brush.fillRect(left - 10, top - 10, 20, 20);
          brush.globalCompositeOperation = "source-over";
        }
      }
      previousPointer = {left, top};
      upload(trail, 2);
    }

    canvas.addEventListener("webglcontextlost", event => {
      event.preventDefault();
      active = false;
    });
    canvas.addEventListener("webglcontextrestored", initialize);
    initialize();

    return {
      draw({progress, time, skyReveal, cloudReveal, pointerX = 0, pointerY = 0, reduced = false}) {
        if (!active || gl.isContextLost()) return false;
        if (!sky.naturalWidth || !sky.complete) return false;
        if (skySource !== sky.currentSrc) {
          if (!upload(sky, 0)) return false;
          skySource = sky.currentSrc;
        }
        const hasVideoFrame = !reduced && walk.readyState >= 2 && walk.videoWidth > 0;
        let hasWalk = hasVideoFrame && frameSource === walk && frameTime === walk.currentTime;
        if (hasVideoFrame && !hasWalk && upload(walk, 1)) {
          frameSource = walk;
          frameTime = walk.currentTime;
          hasWalk = true;
        }
        if (!hasWalk && still.complete && still.naturalWidth) {
          if (frameSource === still || upload(still, 1)) {
            frameSource = still;
            hasWalk = true;
          }
        }
        if (!hasWalk && progress > .23) return false;

        const frameWidth = canvas.clientWidth;
        const frameHeight = canvas.clientHeight;
        if (!frameWidth || !frameHeight) return false;
        const width = Math.min(document.documentElement.clientWidth, frameWidth);
        const height = Math.min(canvas.parentElement.clientHeight || window.innerHeight, frameHeight, window.innerHeight);
        const portrait = width < height;
        const density = Math.min(window.devicePixelRatio || 1, portrait ? 2 : 1.5);
        const pixelWidth = Math.round(frameWidth * density);
        const pixelHeight = Math.round(frameHeight * density);
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
          canvas.width = pixelWidth;
          canvas.height = pixelHeight;
        }
        gl.viewport(0, 0, pixelWidth, pixelHeight);

        const amount = clamp(progress);
        const padX = portrait ? .08 : .08 + .1 * clamp((width - 393) / (1600 - 393));
        const padY = .06 + .07 * clamp((height - 664) / (800 - 664));
        const innerHeight = height * (1 - padY);
        const walkWidth = Math.min(Math.max(width * 1.04, innerHeight * 1.772 * 1.04),
                                   portrait ? height * .8 * 1.772 : Infinity);
        const walkHeight = walkWidth / 1.772;
        const endCenter = .5 * (height + innerHeight) - .465 * walkHeight;
        const walkCenter = endCenter + (1 - amount) * height * 1.35 * 5 / 7;
        const endHorizon = endCenter - .07 * walkHeight;
        const horizon = endHorizon + (1 - amount) * (1.06 * height - endHorizon);
        const borderTime = clamp(amount * 2 * 1.35 / 2.35);
        const eased = borderTime === 1 ? 1 : 1 - Math.pow(2, -10 * borderTime);
        const border = eased === 0 ? 0 : Math.pow(2, 10 * (eased - 1));
        updateTrail(pointerX, pointerY, previousTime < 0 ? 1 / 60 : Math.max(0, time - previousTime), reduced);
        previousTime = time;
        gl.uniform2f(uniforms.frameSize, frameWidth, frameHeight);
        gl.uniform2f(uniforms.viewSize, width, height);
        gl.uniform3f(uniforms.walkRect, walkWidth, walkCenter, walkHeight);
        gl.uniform1f(uniforms.horizon, horizon);
        gl.uniform1f(uniforms.scrollProgress, amount);
        gl.uniform1f(uniforms.seconds, reduced ? 0 : time);
        gl.uniform1f(uniforms.skyReveal, reduced ? 1 : clamp(skyReveal));
        gl.uniform1f(uniforms.cloudReveal, reduced ? 1 : clamp(cloudReveal));
        gl.uniform2f(uniforms.borderSize, width * (.5 * (1 - padX * border) + (1 - border) * .02),
                     height * (.5 * (1 - padY * border) + (1 - border) * .02));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      }
    };
  };
})();
