# 3D-Tools · Convert PNG to 3D

A browser-based tool for turning a transparent logo or simple image into an extruded 3D model. The conversion runs locally in your browser; images are not sent to an application server.

![3D-Tools Convert PNG to 3D preview](docs/preview.jpg)

## Features

- Upload PNG, JPG, or WebP images up to 15 MB.
- Detect the image silhouette and create extruded 3D geometry.
- Optionally remove a solid background connected to the image edges.
- Adjust transparency threshold, model depth, bevel, and side color.
- Inspect the result in an interactive Three.js viewport: orbit, zoom, and reset the view.
- See approximate triangle count, model dimensions, and separate silhouette count.
- Export as **GLB** with the image texture or **STL** for geometry-only workflows.
- Use without an account or API key. Image processing and export stay in the browser.

## Preview and usage

1. Open the deployed page or run the app locally.
2. Choose a PNG, JPG, or WebP file, or drop it into the preview area.
3. For a clean outline, use a transparent image. The optional edge-background removal works best with a plain, uniform background.
4. Adjust transparency threshold, extrusion depth, bevel, or side color. The preview rebuilds as settings change.
5. Drag in the viewport to rotate and scroll to zoom.
6. Choose GLB or STL, then select **Unduh model**.

GLB includes the image texture. STL stores geometry only and is intended for workflows that do not require color or texture.

## Run locally

Requirements: Node.js 20 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To create a production build:

```sh
npm run build
npm run preview
```

## Deployment

The app is a static site. It can be hosted on GitHub Pages, Cloudflare Pages, Netlify, Vercel, or any static web host:

- **GitHub Pages:** the included workflow builds and publishes the `dist` directory on pushes to `main`. In repository settings, choose **Pages → Build and deployment → GitHub Actions**.
- **Other static hosts:** connect this repository and use `npm ci` as the install command and `npm run build` as the build command. Set the publish/output directory to `dist`.
- **Custom website:** serve the generated `dist` files from a subpath or static asset host. Set `BASE_PATH` at build time when the host needs a specific asset base path.

No server process, database, paid service, secret, or environment token is required for conversion.

## Configuration

`config.js` contains the upload-size limit, image and contour resolutions, edge background tolerance, and alpha threshold. These are safe client-side limits; no credentials belong in this project.

## Privacy and limitations

- The selected image is processed in the browser and is not uploaded by this app.
- GLB texture maps are generated from the uploaded image. Keep the source image rights in mind before sharing the model.
- Automatic background removal only removes a similar color connected to the image border; it is not an AI segmentation tool.
- Small details can be simplified by the silhouette sampling resolution. Use a high-contrast image with a clear outline for best results.
- STL does not support the original image texture.

## Non-commercial terms

This project is for **non-commercial use only**. Do not sell, sublicense, or bundle the source code, the app, or modified versions for sale. See [LICENSE](./LICENSE). The preview image is provided for project documentation and is not a license to resell the pictured design or any generated model.

## Tests

```sh
npm test
```
