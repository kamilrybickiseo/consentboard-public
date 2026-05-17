# ConsentBoard Public CDN Mirror

Tertiary CDN tier for [consentboard.com](https://consentboard.com) cookie consent platform.

This repo serves `cmp.js`, `cmp-loader.js`, and `snippet.js` via **jsdelivr CDN** as a 3rd-level failover (primary: consentboard.com OVH WAW, secondary: cdn.consentboard.com OVH SBG, tertiary: jsdelivr).

**Auto-mirror:** files synced from production manually after each release. For up-to-date version, use primary `https://consentboard.com/cmp.js?id=YOUR_ID`.

**jsdelivr URLs:**
- `https://cdn.jsdelivr.net/gh/kamilrybickiseo/consentboard-public@main/cmp.js`
- `https://cdn.jsdelivr.net/gh/kamilrybickiseo/consentboard-public@main/cmp-loader.js`
- `https://cdn.jsdelivr.net/gh/kamilrybickiseo/consentboard-public@main/snippet.js`

License: proprietary (NPROFIT Kamil Rybicki, CEIDG). Mirror for redundancy purposes only.
