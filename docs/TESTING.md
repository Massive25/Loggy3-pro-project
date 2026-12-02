# Development and Testing

## Test parser

Start a local server:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/tests/test.html`.

Every result should show `PASS`.

## Browser support

Use a current Chrome, Edge, Firefox, or Safari release. Service workers require HTTP on localhost or HTTPS on GitHub Pages.

## Manual smoke test

1. Add a received transaction.
2. Add a sent transaction.
3. Search for a party or code.
4. Delete one entry.
5. Export CSV.
6. Reload the page and verify saved data.
