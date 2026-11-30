// Runs OpenCascade (WASM) off the UI thread and returns typed arrays.
importScripts('occt-import-js.js');

let occtPromise = null;
function getOcct() {
  if (!occtPromise) {
    occtPromise = occtimportjs({ locateFile: (p) => p });
  }
  return occtPromise;
}

onmessage = async (ev) => {
  const { format, buffer, quality } = ev.data;
  try {
    postMessage({ type: 'progress', text: 'Starting CAD kernel…' });
    const occt = await getOcct();
    postMessage({ type: 'progress', text: 'Reading ' + format.toUpperCase() + ' and tessellating…' });
    // quality: 'draft' | 'normal' | 'fine'
    const lin = quality === 'fine' ? 0.0004 : quality === 'draft' ? 0.004 : 0.001;
    const ang = quality === 'fine' ? 0.2 : quality === 'draft' ? 0.8 : 0.5;
    const params = {
      linearUnit: 'millimeter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: lin,
      angularDeflection: ang,
    };
    const result = occt.ReadFile(format, new Uint8Array(buffer), params);
    if (!result || !result.success) {
      postMessage({ type: 'error', text: 'The CAD kernel could not read this file.' });
      return;
    }
    const transfer = [];
    const meshes = result.meshes.map((m) => {
      const pos = new Float32Array(m.attributes.position.array);
      const nrm = m.attributes.normal ? new Float32Array(m.attributes.normal.array) : null;
      const idx = new Uint32Array(m.index.array);
      transfer.push(pos.buffer, idx.buffer);
      if (nrm) transfer.push(nrm.buffer);
      return {
        name: m.name || '',
        color: m.color || null,
        faces: (m.brep_faces || []).map((f) => [f.first, f.last, f.color || null]),
        position: pos,
        normal: nrm,
        index: idx,
      };
    });
    postMessage({ type: 'done', root: result.root, meshes }, transfer);
  } catch (e) {
    postMessage({ type: 'error', text: 'CAD import failed: ' + (e && e.message ? e.message : e) });
  }
};
