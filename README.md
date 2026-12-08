# PartView

Ad-free, offline Android viewer for 3D CAD and mesh files.

**Formats:** STEP / STP · STL (ASCII & binary) · SolidWorks SLDPRT / SLDASM (SLDDRW as preview image) · IGES / IGS · BREP · OBJ · PLY · 3MF · GLB / glTF

## Features
- Opens files from the in-app picker, "Open with…" in any file manager, or the Android share sheet
- Touch navigation: 1 finger rotate, pinch zoom, 2-finger pan, **double-tap to set the rotation center**
- Orbit (turntable) or free (trackball) rotation; perspective or orthographic projection
- Standard views (top / front / right / iso …) and fit-to-view
- Display styles: shaded, shaded + edges, wireframe, X-ray; optional smooth shading for scans
- STEP colors and full assembly tree with per-part show / hide / isolate / focus
- Tap a part to select it
- Section view on X / Y / Z with slider and flip (cut faces shown in red)
- Point-to-point measuring with vertex snapping (distance + ΔX/ΔY/ΔZ)
- Model info: bounding box, triangle count, surface area, volume
- Share a PNG snapshot
- Recent files list
- No internet permission, no ads, no tracking

## SolidWorks files
SolidWorks parts and assemblies are shown using the display mesh SolidWorks saves inside the file
(the same triangles SolidWorks draws on screen), so no SolidWorks or Parasolid license is needed.
Works for SolidWorks 2012-era (OLE) files and current releases. Limitations: the mesh is SolidWorks'
display resolution (fine for viewing and measuring, not exact B-rep), some part-level appearance colors
are not decoded yet, and sketch-only parts or drawings show the embedded preview image instead.

## Building
GitHub Actions builds a signed APK on every push to `main` and publishes it as a release
(see `.github/workflows/build.yml`). Download the APK from the Releases page and sideload it.

The viewer UI lives in `web/src/main.js` and is bundled into
`app/src/main/assets/viewer/viewer.js` (committed, so CI doesn't need Node):

```
cd web && npm install && npm run build
```

STEP/IGES are converted to millimetres. Mesh units (STL etc.) are set in Settings.
