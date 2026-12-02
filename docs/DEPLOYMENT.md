# Deployment Guide

## GitHub Pages

1. Open repository **Settings**.
2. Select **Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select `main` and `/ (root)`.
5. Save.

## Local server

```bash
python3 -m http.server 8000
```

## Troubleshooting

- A 404 means Pages is not enabled or the deployment is still running.
- Module or stylesheet issues usually indicate a file path or server problem.
- Service workers cache old files; use a hard refresh after deployment.
