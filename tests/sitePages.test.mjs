// What search engines, shared links and a wrong address get to see: the files agree on one site
// address, and everything they point at exists.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const file = path => new URL(`../${path}`, import.meta.url)
const read = path => readFileSync(file(path), 'utf8')
const index = read('index.html')
const meta = name => index.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`))?.[1]

const site = index.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
assert.equal(site, 'https://world-oceanarium.com/', "the site's own address, not the vercel.app one")
assert.equal(meta('og:url'), site)
assert.match(read('public/robots.txt'), new RegExp(`^Sitemap: ${site}sitemap\\.xml\\r?$`, 'm'))
assert.deepEqual([...read('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]), [site])

const description = meta('description')
assert.ok(description.length > 50 && description.length <= 160, `the description has ${description.length} characters; searches cut it at about 160`)
assert.equal(meta('og:description'), description)
assert.equal(meta('og:title'), index.match(/<title>([^<]+)<\/title>/)[1])

// A JPEG's size stands in its frame header.
function jpegSize(data) {
  for (let at = 2; at < data.length; at += 2 + data.readUInt16BE(at + 2)) {
    const marker = data[at + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [data.readUInt16BE(at + 7), data.readUInt16BE(at + 5)]
  }
  return null
}
const image = meta('og:image')
assert.ok(image.startsWith(site), 'the share image needs its full address')
const picture = readFileSync(file(`public/${image.slice(site.length)}`))
assert.deepEqual(jpegSize(picture), [Number(meta('og:image:width')), Number(meta('og:image:height'))])
assert.ok(picture.length < 300_000, 'chat apps skip a heavy share image')
assert.ok(meta('og:image:alt'))

// The 404 page answers at any depth and without the app: root links only, no script.
const notFound = read('404.html')
assert.match(notFound, /<a href="\/">/)
assert.doesNotMatch(notFound, /<script|<link rel="stylesheet"/)
const links = [...notFound.matchAll(/(?:href="|src="|url\(['"]?)([^"')]+)/g)].map(match => match[1])
for (const link of links) {
  assert.ok(link.startsWith('/'), `${link} breaks below the root`)
  assert.ok(link === '/' || existsSync(file(link.slice(1))) || existsSync(file(`public${link}`)), `${link} does not exist`)
}
assert.match(read('vite.config.js'), /'404\.html'/, 'the build has to include the page')

console.log(`Site pages: robots, sitemap, share tags and the 404 page agree on ${site}`)
