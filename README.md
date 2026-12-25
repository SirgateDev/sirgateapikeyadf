# Sirgate Key Manager

API keys with device binding, expiry, usage history (last 50 events per key) and device reset.

## Structure
    api/index.js          all routes (one function, shared memory)
    lib/store.js          in-memory data
    lib/auth.js           password, sessions, CSRF, rate limits
    lib/keys.js           key logic, history, statistics
    public/dashboard.html, css/style.css, js/dashboard.js
    vercel.json, package.json

## Limits you must know
- Data, sessions and rate limits live in one instance's memory. Instances are isolated and can restart at any time, so keys can vanish or "Key not found" / "Login required" can appear at random. Global variables are NOT shared storage.
- The password is hardcoded and sessions are in memory: prototype security only. Keep the GitHub repo private and do not protect anything sensitive with this.
- Rate limits are per instance.
- checkKey travels in the URL, so it can appear in platform request logs.
- Full keys are kept in memory so the dashboard can reveal and copy them.

## Run locally
    npm i -g vercel
    vercel dev
Open http://localhost:3000/dashboard . Use http://localhost, not a LAN IP (the cookie is Secure; Safari may refuse it on localhost).

## Deploy
1. GitHub: create a private repo, then
       git init && git add . && git commit -m "init"
       git branch -M main
       git remote add origin https://github.com/YOU/sirgate-key-manager.git
       git push -u origin main
2. Vercel: Add New > Project, import the repo, preset "Other", no build command, Deploy.
3. Open https://YOUR-APP.vercel.app/dashboard

## curl
    B=https://YOUR-APP.vercel.app
    curl $B/api/health
    curl -c jar -H 'Content-Type: application/json' -d '{"password":"sirgatekeydash"}' $B/api/auth/login
    CSRF=paste_csrf_from_login
    curl -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' -d '{"count":2,"days":30}' $B/api/keys
    curl "$B/?checkKey=KEY&device_id=DEVICE_123"
    curl -b jar $B/api/keys
    curl -b jar $B/api/stats
    curl -b jar $B/api/keys/ID/history
    curl -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' -d '{}' $B/api/keys/ID/reset
    curl -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' -d '{"days":90}' $B/api/keys/ID/expiry
Same form as reset for /revoke and /activate.
    curl -b jar -X DELETE -H "X-CSRF-Token: $CSRF" $B/api/keys/ID
