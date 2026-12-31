# Joe’s Tech Repair

Repair services in Baldwin Park, California, with an interactive iPhone teardown, display options, repair photos, and Joe’s portfolio.

## Run locally

```sh
python3 scripts/preview-repair.py
```

Open [the local preview](http://127.0.0.1:8891/). This loopback server checks the quote form’s POST data and discards it without storing the request or sending email.

## Validate and build

```sh
python3 scripts/build-repair.py
node scripts/check-teardown-viewer.mjs
```

The build validates the seven site pages and packages their assets into `dist`. Netlify serves joetechrepair.com from `frontend/public`. The GitHub Pages workflow publishes a separate static copy from `dist` on pushes to `main`.

## Quote delivery

The contact page uses [Netlify Forms](https://docs.netlify.com/manage/forms/setup/) with the form name `quote-request`. Netlify detects the form during deployment, stores submissions, and sends [email notifications](https://docs.netlify.com/manage/forms/notifications/) to the recipient set in the project dashboard. The customer's `email` field supplies the reply address. Keep the notification recipient in Netlify settings and form detection enabled. The current project notification covers all submissions on this site.

When changing the recipient, verify that the destination mailbox can receive email and that the domain has the mail provider’s [MX records](https://docs.netlify.com/manage/domains/configure-domains/dns-records/). If Netlify shows the recipient as pending, the mailbox owner needs to confirm the notification using the link in Netlify’s email.

After a Netlify deployment, check that `quote-request` appears under Forms. Keep the `%{submissionId}` placeholder in the email subject so separate quotes have distinct conversation subjects. The GitHub Pages contact page sends visitors to the Netlify-hosted form because the static copy cannot process submissions. The older backend and SMTP variables are unused by this form.

### Recovering a missing quote

Netlify [sends email for verified submissions](https://docs.netlify.com/manage/forms/notifications/). A successful POST alone does not confirm delivery. In the project dashboard, open **Forms → quote-request** and switch from **Verified submissions** to **Spam submissions**. Select only requests you recognize as genuine and choose **Mark as verified**. Check Gmail for the notification and follow up from the saved details if needed. Keep the [spam filter](https://docs.netlify.com/manage/forms/spam-filters/) enabled. When checking programmatically, use the [spam submissions endpoint](https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/#get-spam-submissions) with `state=spam`. A normal submissions query returns only verified requests.

Repair photographs are local WebP files in `frontend/public/assets/images`. The homepage uses `open-phone.webp` and `devices.webp` as illustrations. The repair gallery features photos from Joe’s workbench. DM Sans and Caveat are served locally with their licenses in `frontend/public/assets/fonts`.

The optional iPhone 12 teardown page runs in the site’s own Three.js renderer with local geometry, textures, and decoder files. No embedded player or third-party viewer connection is used.

Model by Peter_D, licensed under CC BY 4.0; see `frontend/public/assets/models/IPHONE12-CREDITS.txt`. Original component geometry is preserved, with compact web textures and Meshopt compression. Three.js and Meshoptimizer licenses are included with the libraries.
