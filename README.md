# Blendsy app prototype

Updated from the supplied Blendsy React + Vite project.

## Included updates
- Uses the supplied Blendsy logo from `public/products/blendsy-logo.png`.
- Uses the supplied homepage video at `public/blendsy-hero.mp4` in the existing “Your kitchen, your signature” hero.
- Adds 25 image-backed items to the Explore the flavour shelf and full Explore catalogue.
- Adds a horizontal product shelf with desktop mouse-drag support, native trackpad/touch scrolling, scroll snapping and previous/next arrows.
- Adds a D2C Reels page with 8 sample entries. The supplied video is used for the video reel; image-based entries are labelled “Photo story”. Likes, saves, follows and comments are stored locally. Share uses the device share sheet when available, otherwise copies the reel URL.
- Replaces `public/blend-lab.html` with the newly supplied Blend Lab HTML. The existing Blend Studio iframe continues to load that file.
- Existing app fonts, typography declarations, colour tokens, D2C/B2B navigation structure and existing page styling have been retained; new styles are appended for the requested components.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Notes
- Product prices were not supplied for the new image set, so new products display “See details” rather than fabricated prices. The cart prototype accepts them but totals remain zero until actual prices are entered.
- The 25 shelf entries use 8 labelled Blendsy masala pack images, 6 individual spice images and 11 relevant spice-market / spice-story images from the supplied asset archive. The remaining supplied images are retained in `public/products` for future use.
- The Reels page has one supplied video and seven clearly labelled image-based photo stories because no additional reel videos were supplied.
- This package is a front-end prototype. Real authentication, payments, inventory, product pricing and backend services still need integration.
