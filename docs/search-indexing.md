# Search indexing

Public listings, the homepage, All ads and the six local SEO landing pages remain eligible for indexing. Account, authentication, posting, Admin and welcome flows receive `X-Robots-Tag: noindex, nofollow`, including nested URLs and redirects. Login and password pages also declare robots metadata; existing account/posting layouts retain their metadata.

`robots.txt` permits crawling of account, login, My ads and posting routes so Google can read the noindex instruction and remove previously indexed URLs. Authentication and authorization still protect private data. API routes, private welcome/Admin routes, ad editing and design previews remain blocked. Development/simulation hosts still disallow all crawling.

Category filters are retired. The All ads page supports item text and location search. Old `category` query parameters on `/` and `/ads` return HTTP308 redirects with that parameter removed; other search/location parameters are preserved. Public ad detail pages and the six local landing pages are unaffected. The homepage and All ads declare their canonical public URLs.

Checks:

- `node --import tsx --test tests/search-indexing.test.mts`
- `npx playwright test e2e/home-browse.spec.ts`
- `npx playwright test -c playwright.normal.config.ts e2e-normal/search-indexing.spec.ts`

No migration or new environment variables are required. Google applies these instructions when it recrawls and processes URLs; deployment does not instantly remove existing search results.
