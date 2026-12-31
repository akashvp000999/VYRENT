import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractFirstImageUrlFromHtml,
  extractPageMetadataFromHtml,
  isPrivateOrBlockedHostname,
  isPrivateOrBlockedIp,
} from './linkImageExtractor';

test('isPrivateOrBlockedIp blocks loopback, private, link-local, metadata, and reserved IPs', () => {
  const blocked = [
    '0.0.0.0',
    '127.0.0.1',
    '127.55.1.9',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '224.0.0.1',
    '::1',
    '::',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
    '::ffff:7f00:1',
  ];
  for (const ip of blocked) {
    assert.equal(isPrivateOrBlockedIp(ip), true, `Expected blocked: ${ip}`);
  }

  const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'];
  for (const ip of allowed) {
    assert.equal(isPrivateOrBlockedIp(ip), false, `Expected allowed: ${ip}`);
  }
});

test('isPrivateOrBlockedHostname blocks localhost and internal hostnames', () => {
  assert.equal(isPrivateOrBlockedHostname('localhost'), true);
  assert.equal(isPrivateOrBlockedHostname('app.localhost'), true);
  assert.equal(isPrivateOrBlockedHostname('printer.local'), true);
  assert.equal(isPrivateOrBlockedHostname('metadata.google.internal'), true);
  assert.equal(isPrivateOrBlockedHostname('127.0.0.1'), true);
  assert.equal(isPrivateOrBlockedHostname('[::1]'), true);
  assert.equal(isPrivateOrBlockedHostname('example.com'), false);
  assert.equal(isPrivateOrBlockedHostname('m.media-amazon.com'), false);
});

test('extractFirstImageUrlFromHtml prefers og:image and resolves relative URLs', () => {
  const html = `
    <html>
      <head>
        <meta name="twitter:image" content="/tw.jpg" />
        <meta property="og:image" content="/images/hero.jpg?w=800&amp;q=80" />
      </head>
      <body><img src="/body.png" /></body>
    </html>
  `;
  assert.equal(
    extractFirstImageUrlFromHtml(html, 'https://shop.example.com/item/1'),
    'https://shop.example.com/images/hero.jpg?w=800&q=80'
  );
});

test('extractFirstImageUrlFromHtml falls back to twitter:image and first raster img', () => {
  const twHtml = `<meta name="twitter:image" content="https://cdn.example.com/card.webp">`;
  assert.equal(
    extractFirstImageUrlFromHtml(twHtml, 'https://example.com'),
    'https://cdn.example.com/card.webp'
  );

  const imgHtml = `
    <html><body>
      <img src="/icons/logo.svg" />
      <img src="/pixel.gif" width="1" height="1" />
      <img src="/media/product.jpg" width="600" height="600" />
    </body></html>
  `;
  assert.equal(
    extractFirstImageUrlFromHtml(imgHtml, 'https://example.com/p/shoe'),
    'https://example.com/media/product.jpg'
  );
});

test('extractFirstImageUrlFromHtml rejects unsafe schemes and private URLs', () => {
  const badMeta = `
    <meta property="og:image" content="javascript:alert(1)" />
    <meta name="twitter:image" content="http://127.0.0.1/secret.png" />
    <img src="data:image/png;base64,AAAA" />
    <img src="http://169.254.169.254/latest/meta-data/" />
  `;
  assert.equal(extractFirstImageUrlFromHtml(badMeta, 'https://example.com'), null);
});

test('extractPageMetadataFromHtml extracts JSON-LD Product image and name', () => {
  const html = `
    <html>
      <head>
        <title>Robot Check</title>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Product",
                "name": "Wireless Earbuds Pro | Flipkart.com",
                "image": ["https://rukminim2.flixcart.com/image/earbuds.jpg"]
              }
            ]
          }
        </script>
      </head>
      <body></body>
    </html>
  `;
  const meta = extractPageMetadataFromHtml(html, 'https://www.flipkart.com/p/earbuds');
  assert.equal(meta.imageUrl, 'https://rukminim2.flixcart.com/image/earbuds.jpg');
  assert.equal(meta.title, 'Wireless Earbuds Pro');
});

test('extractPageMetadataFromHtml extracts Amazon data-old-hires and data-a-dynamic-image', () => {
  const hiResHtml = `
    <html>
      <head><title>Mechanical Keyboard - Amazon.in</title></head>
      <body>
        <img id="landingImage" data-old-hires="https://m.media-amazon.com/images/I/71ABC.jpg" src="https://m.media-amazon.com/images/I/thumb.jpg" />
      </body>
    </html>
  `;
  const meta1 = extractPageMetadataFromHtml(hiResHtml, 'https://www.amazon.in/dp/B012345678');
  assert.equal(meta1.imageUrl, 'https://m.media-amazon.com/images/I/71ABC.jpg');
  assert.equal(meta1.title, 'Mechanical Keyboard');

  const dynHtml = `
    <html>
      <head><title>Access Denied</title></head>
      <body>
        <img data-a-dynamic-image='{"https://m.media-amazon.com/images/I/dyn-small.jpg":[300,300],"https://m.media-amazon.com/images/I/dyn-large.jpg":[1200,1200]}' />
      </body>
    </html>
  `;
  const meta2 = extractPageMetadataFromHtml(dynHtml, 'https://www.amazon.in/dp/B087654321');
  assert.equal(meta2.imageUrl, 'https://m.media-amazon.com/images/I/dyn-large.jpg');
  assert.equal(meta2.title, null);
});
