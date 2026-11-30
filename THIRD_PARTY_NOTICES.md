# Third-party notices

PartView bundles the following open-source components (all run offline, inside the app):

| Component | License | Use |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) 0.187.0 | MIT | 3D rendering, STL/OBJ/PLY/3MF/glTF loaders, camera controls |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 0.10.0 | MIT | Fast tap-picking and measuring on large meshes |
| [occt-import-js](https://github.com/kovacsv/occt-import-js) 0.0.23 | LGPL-2.1 | STEP / IGES / BREP import (WebAssembly build of OpenCascade) |
| [Open CASCADE Technology](https://dev.opencascade.org) | LGPL-2.1 with OCCT exception | CAD kernel inside occt-import-js |

The LGPL components are shipped unmodified as separate files (`app/src/main/assets/viewer/occt-import-js.js`
and `.wasm`) and can be replaced. Full license texts are in `app/src/main/assets/viewer/license.*.txt`.
