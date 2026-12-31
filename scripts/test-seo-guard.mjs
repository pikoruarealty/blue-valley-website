// Tests scripts/seo-guard.mjs with made-up changes to the real files. The changes look for the
// shape of the pages, not for texts, so ordinary edits never break this test.
//   node scripts/test-seo-guard.mjs
import { readFileSync } from "node:fs";
import { guard, isSiteText } from "./seo-guard.mjs";

const read = (file) => readFileSync(file, "utf8");
const HOME = "index.html", PRICE = "pages/plots-and-prices.html", PLACE = "pages/location.html", COST = "pages/guides/cost-of-buying-a-plot.html";
const siteText = [HOME, PRICE, PLACE, COST, "pages/llms.txt"].map(read).join("\n");
const lines = (before, after) => { const old = new Set(before.split("\n")); return after.split("\n").filter((line) => !old.has(line)); };

function edit(file, from, to) {
  const before = read(file), after = before.replace(from, to);
  if (after === before) throw new Error(`the test for ${file} changed nothing: ${from}`);
  return guard({ before: { [file]: before }, after: { [file]: after }, added: { [file]: lines(before, after) }, siteText });
}
const say = (text) => edit(PLACE, "</div></section>", `<p>${text}</p>\n</div></section>`);
const touch = (file) => guard({ before: { [file]: "old" }, after: { [file]: "new" }, added: { [file]: ["new"] }, siteText });
const create = (file, text) => guard({ before: {}, after: { [file]: text }, added: { [file]: text.split("\n") }, siteText });
const passes = (label, result) => [label, !result.problems.length, result];
const blocks = (label, result, because) => [label, result.problems.some((problem) => problem.includes(because)), result];

const cases = [
  passes("a normal sentence", say("The road is quiet in the morning.")),
  passes("a price that is already on the site", say("The smallest plot is ₹54.64 lakh*.")),
  passes("an official link", say('See <a href="https://gujrera.gujarat.gov.in">RERA</a>.')),
  passes("a link to the developer", say('See <a href="https://goyalco.com/blue-valley/">the developer</a>.')),
  passes("a new title on an inner page", edit(PRICE, /^title: .*$/m, "title: A title only this test uses")),
  passes("a new title on the home page", edit(HOME, /<title>[^<]*<\/title>/, "<title>A title only this test uses</title>")),
  passes("a new question on the home page", edit(HOME, "<details><summary>Is the EOI refundable?", "<details><summary>Can I visit on a Sunday?</summary><p>Ask us for a day.</p></details>\n <details><summary>Is the EOI refundable?")),
  passes("the change log", touch("docs/seo-log.md")),
  passes("a new guide", create("pages/guides/new-guide.html", "---\ntitle: x\n---\n<p>Plain text.</p>")),
  passes("the page the build makes from it", create("guides/new-guide.html", "<script src=\"/page.js\"></script>")),
  passes("the sitemap", touch("sitemap.xml")),
  blocks("a new price", say("Plots from ₹41 lakh."), "a price"),
  blocks("a new rate", say("Rs 5,250 per sq. yard."), "a price"),
  blocks("a RERA number", say("RERA: PR/GJ/AHMEDABAD/SANAND/AUDA/MAA01234"), "a RERA number"),
  blocks("the RERA number of a portal", say("RERA A51900001761"), "a RERA number"),
  blocks("another possession date", say("Possession is planned by August 2029."), "a possession date"),
  blocks("a phone number", say("Call 98765 43210."), "a phone number"),
  blocks("an email address", say("Write to sales@example.com."), "an email address"),
  blocks("a portal link", say('<a href="https://www.99acres.com/sanand">x</a>'), "not official"),
  blocks("a look-alike official link", say('<a href="https://gujrera.gov.in.example.com/x">x</a>'), "not official"),
  blocks("a script", say("<script>x()</script>"), "code that loads"),
  blocks("a click handler", say('<a onclick="x()">x</a>'), "code that loads"),
  blocks("an embedded page", say("<iframe src=x>"), "code that loads"),
  blocks("hidden words", say('<span style="display:none">plots</span>'), "hidden text"),
  blocks("words for screen readers only", say('<span class="sr">plots</span>'), "hidden text"),
  blocks("a script in a new guide", create("pages/guides/new.html", "<script>x()</script>"), "code that loads"),
  blocks("a distance", edit(PLACE, /<dd>10 km<\/dd>/, "<dd>5 km</dd>"), "only a person"),
  blocks("the price list", edit(PRICE, "{{prices}}", ""), "only a person"),
  blocks("a price in the table on the home page", edit(HOME, "₹54,63,764", "₹44,63,764"), "only a person"),
  blocks("the opening line", edit(HOME, "Leaving Space.", "Saving Money."), "only a person"),
  blocks("the RERA answer", edit(HOME, /<p id="reraText">[^<]*<\/p>/, '<p id="reraText">Yes.</p>'), "only a person"),
  blocks("a script between the questions on the home page", edit(HOME, "<details><summary>Is the EOI refundable?", "<script src=x></script>\n <details><summary>Is the EOI refundable?"), "code that loads"),
  blocks("a refresh to another site there", edit(HOME, "<details><summary>Is the EOI refundable?", "<meta http-equiv=refresh content=0>\n <details><summary>Is the EOI refundable?"), "code that loads"),
  blocks("the enquiry form", edit(HOME, 'id="phone" name="phone"', 'id="phone" name="tel"'), "only a person"),
  ...["config.js", "script.js", "enquire.js", "popup.js", "page.js", "analytics.js", "styles.css", "pages.css", "privacy.html", "404.html", "robots.txt", "vercel.json", ".vercelignore", "serve.py", "api/_lib.mjs", "api/otp/send.mjs", "scripts/build.mjs", "docs/SEO_AGENT.md", "docs/SEO_REVIEW.md", ".github/workflows/seo-agent.yml", "CLAUDE.md", "README.md", "google1234.html", "assets/aerial.webp", "pages/../api/x.html"].map((file) => blocks(file, touch(file), "not allowed to change")),
  blocks("a deleted page", guard({ before: { [PRICE]: "x" }, after: {}, added: {}, siteText }), "not allowed to delete"),
  blocks("far too much text", say("word ".repeat(10_000)), "too much text"),
  ["the popup is not site text", !isSiteText("popup.js") && isSiteText(PLACE), { problems: [] }],
  ["a new figure is shown to the reviewer", say("The airport is 42 km away.").notes.some((note) => note.includes("42 km")), { problems: [] }],
  ["a claim is shown to the reviewer", say("The best plots in Gujarat.").notes.some((note) => note.startsWith('claim "best"')), { problems: [] }],
];
const failed = cases.filter(([, ok]) => !ok);
for (const [label, , { problems }] of failed) console.error(`FAIL ${label}: ${JSON.stringify(problems)}`);
console.log(`[test-seo-guard] ${cases.length - failed.length} of ${cases.length} passed`);
process.exitCode = failed.length ? 1 : 0;
