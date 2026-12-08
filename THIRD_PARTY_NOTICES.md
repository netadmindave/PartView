# Third-party notices

PartView bundles the following open-source components (all run offline, inside the app):

| Component | License | Use |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) 0.187.0 | MIT | 3D rendering, STL/OBJ/PLY/3MF/glTF loaders, camera controls |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 0.10.0 | MIT | Fast tap-picking and measuring on large meshes |
| [occt-import-js](https://github.com/kovacsv/occt-import-js) 0.0.23 | LGPL-2.1 | STEP / IGES / BREP import (WebAssembly build of OpenCascade) |
| [SldFile](https://github.com/weianweigan/sldfile) (decoder logic ported to JS in `web/src/sldworks.js`) | PolyForm Noncommercial 1.0.0 | SolidWorks .sldprt/.sldasm display-mesh decoding |
| [cfb](https://github.com/SheetJS/js-cfb) 1.2.2 | Apache-2.0 | Reading older (OLE) SolidWorks files |
| [Open CASCADE Technology](https://dev.opencascade.org) | LGPL-2.1 with OCCT exception | CAD kernel inside occt-import-js |

The LGPL components are shipped unmodified as separate files (`app/src/main/assets/viewer/occt-import-js.js`
and `.wasm`) and can be replaced. Full license texts are in `app/src/main/assets/viewer/license.*.txt`.

The SolidWorks decoder is derived from SldFile, which is licensed for **noncommercial use only**
(PolyForm Noncommercial 1.0.0, text in `license.sldfile.txt`). PartView is a personal, noncommercial tool.
