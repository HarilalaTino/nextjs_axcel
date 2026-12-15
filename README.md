
## Deployment

Create a standalone build for staging or production:

```bash
npm run build:staging
# or
npm run build:prod
```

Package the standalone output and print its build ID:

```bash
rm -f build.tar.gz
tar -czf build.tar.gz -C .next/standalone .
tar -xOzf build.tar.gz ./.next/BUILD_ID # optionnal for verification Build Id
```
