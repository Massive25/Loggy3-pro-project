# Deployment Guide

## GitHub Pages

1. Open repository **Settings**.
2. Select **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Merge the app changes into `main`, then select `main` and `/ (root)`.
5. Save.

GitHub Pages serves the app over HTTPS, which is required for installation and offline support.

## Install on a phone

- **Android:** Open the deployed HTTPS address in Chrome, then choose **Install app** or **Add to Home screen** from the browser menu.
- **iPhone/iPad:** Open the deployed HTTPS address in Safari, tap **Share**, then **Add to Home Screen**.

The app is installed from the browser as a Progressive Web App (PWA); it is not an App Store or Play Store package.

## Local server

```bash
python3 -m http.server 8000
```

## Troubleshooting

- A 404 means Pages is not enabled or the deployment is still running.
- Module or stylesheet issues usually indicate a file path or server problem.
- Service workers cache old files; use a hard refresh after deployment.
